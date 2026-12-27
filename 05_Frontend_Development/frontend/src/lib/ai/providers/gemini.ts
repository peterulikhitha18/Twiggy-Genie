import {
  GoogleGenAI,
  type Content,
  type FunctionDeclaration,
  type Part,
} from "@google/genai";

import {
  buildGenieSystemPrompt,
  validatePlaceOrderGuardrail,
  wrapCatalogData,
} from "@/lib/ai/guardrails";
import type {
  LLMProvider,
  LLMRunTurnInput,
  LLMStreamEvent,
} from "@/lib/ai/types";

const MAX_TOOL_ROUNDS = 10;
const MAX_TRANSIENT_RETRIES = 3;
const CATALOG_TOOLS = new Set(["search_restaurants", "get_menu"]);

function extractErrorText(err: unknown): string {
  if (err instanceof Error) {
    const causeMsg =
      err.cause instanceof Error
        ? err.cause.message
        : err.cause
          ? String(err.cause)
          : "";
    return `${err.message} ${causeMsg}`.trim();
  }
  return String(err);
}

function isTransientGeminiError(err: unknown): boolean {
  const msg = extractErrorText(err).toLowerCase();
  return (
    msg.includes("503") ||
    msg.includes("429") ||
    msg.includes("502") ||
    msg.includes("504") ||
    msg.includes("unavailable") ||
    msg.includes("resource_exhausted") ||
    msg.includes("fetch failed") ||
    msg.includes("econnreset") ||
    msg.includes("etimedout") ||
    msg.includes("eai_again") ||
    msg.includes("und_err_")
  );
}

function parseRetryDelayMs(err: unknown, attempt: number): number {
  const raw = extractErrorText(err);
  const match = raw.match(/retry(?:\s+in|\s*Delay"?\s*:\s*"?)\s*(\d+(?:\.\d+)?)s/i);
  if (match) {
    const secs = Math.min(Math.max(Number(match[1]) + 1, 1), 30);
    if (Number.isFinite(secs)) {
      return Math.round(secs * 1000);
    }
  }
  const jitterMs = Math.floor(Math.random() * 250);
  return 1000 * 2 ** attempt + jitterMs;
}

export class GeminiProvider implements LLMProvider {
  readonly providerName = "gemini";

  async runTurn(
    input: LLMRunTurnInput,
    emit: (event: LLMStreamEvent) => void
  ): Promise<void> {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      emit({
        type: "error",
        error_code: "MISSING_API_KEY",
        message:
          "GEMINI_API_KEY is not configured on the server. Add it to frontend/.env.local.",
      });
      emit({ type: "done" });
      return;
    }

    const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
    const systemPrompt = buildGenieSystemPrompt(input.userProfile);

    const functionDeclarations: FunctionDeclaration[] = input.tools.map((t) => ({
      name: t.name,
      description: t.description,
      parametersJsonSchema: t.inputSchema,
    }));

    const contents: Content[] = input.messages.map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }],
    }));

    const seenSearchKeys = new Set<string>();
    let consecutiveEmptySearches = 0;

    const runStreamWithRetry = async (
      allowTools: boolean
    ): Promise<{
      modelParts: Part[];
      functionCalls: Array<{
        id?: string;
        name: string;
        args: Record<string, unknown>;
      }>;
    }> => {
      for (let attempt = 0; attempt <= MAX_TRANSIENT_RETRIES; attempt++) {
        // Fresh client per attempt avoids reusing a broken HTTP/fetch state after fetch failed
        const ai = new GoogleGenAI({ apiKey });
        const modelParts: Part[] = [];
        const functionCalls: Array<{
          id?: string;
          name: string;
          args: Record<string, unknown>;
        }> = [];
        let emittedText = "";

        try {
          const stream = await ai.models.generateContentStream({
            model,
            contents,
            config: allowTools
              ? { systemInstruction: systemPrompt, tools: [{ functionDeclarations }] }
              : { systemInstruction: systemPrompt },
          });

          for await (const chunk of stream) {
            const candidateParts = chunk.candidates?.[0]?.content?.parts;
            if (Array.isArray(candidateParts)) {
              for (const p of candidateParts) {
                modelParts.push(p);
                if (typeof p.text === "string" && p.text.length > 0) {
                  emittedText += p.text;
                  emit({ type: "token", text: p.text });
                }
                if (p.functionCall?.name && allowTools) {
                  functionCalls.push({
                    id: p.functionCall.id,
                    name: p.functionCall.name,
                    args:
                      p.functionCall.args &&
                      typeof p.functionCall.args === "object"
                        ? (p.functionCall.args as Record<string, unknown>)
                        : {},
                  });
                }
              }
            } else if (typeof chunk.text === "string" && chunk.text.length > 0) {
              emittedText += chunk.text;
              modelParts.push({ text: chunk.text });
              emit({ type: "token", text: chunk.text });
            }
          }
          return { modelParts, functionCalls };
        } catch (err) {
          if (isTransientGeminiError(err) && attempt < MAX_TRANSIENT_RETRIES) {
            if (emittedText.length > 0) {
              contents.push({ role: "model", parts: [{ text: emittedText }] });
              contents.push({
                role: "user",
                parts: [
                  {
                    text: "Continue your previous response seamlessly from where it was cut off without repeating earlier text.",
                  },
                ],
              });
            }
            const delayMs = parseRetryDelayMs(err, attempt);
            await new Promise((r) => setTimeout(r, delayMs));
            continue;
          }
          throw err;
        }
      }
      return { modelParts: [], functionCalls: [] };
    };

    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      const { modelParts, functionCalls } = await runStreamWithRetry(true);

      if (modelParts.length > 0) {
        contents.push({ role: "model", parts: modelParts });
      }

      if (functionCalls.length === 0) {
        emit({ type: "done" });
        return;
      }

      const responseParts: Part[] = [];

      for (const fc of functionCalls) {
        const rawArgs = fc.args;
        emit({
          type: "tool_start",
          tool: fc.name,
          arguments: rawArgs,
        });

        let execArgs = rawArgs;

        // Code-level interception for place_order
        if (fc.name === "place_order") {
          const guard = validatePlaceOrderGuardrail(
            rawArgs,
            input.explicitConfirmation
          );
          if (!guard.allowed) {
            emit({
              type: "tool_result",
              tool: fc.name,
              status: "error",
              summary: guard.message || "Explicit confirmation required.",
            });
            emit({
              type: "confirmation_required",
              message:
                guard.message ||
                "Please confirm your order explicitly in the confirmation modal.",
              confirmation_id:
                typeof rawArgs.confirmation_id === "string"
                  ? rawArgs.confirmation_id
                  : undefined,
            });
            responseParts.push({
              functionResponse: {
                id: fc.id,
                name: fc.name,
                response: {
                  error: {
                    error_code: guard.errorCode,
                    message: guard.message,
                  },
                },
              },
            });
            continue;
          }
          execArgs = guard.sanitizedArgs ?? rawArgs;
        }

        const searchKey =
          fc.name === "search_restaurants"
            ? JSON.stringify(rawArgs, Object.keys(rawArgs).sort())
            : null;
        const isDuplicateSearch =
          searchKey !== null && seenSearchKeys.has(searchKey);
        if (searchKey !== null) {
          seenSearchKeys.add(searchKey);
        }

        try {
          const mcpResult = await input.mcpClient.callTool(fc.name, execArgs);
          const dataPayload = mcpResult.structuredContent;

          if (mcpResult.isError) {
            emit({
              type: "tool_result",
              tool: fc.name,
              status: "error",
              summary: mcpResult.text || "Tool execution failed.",
            });
            responseParts.push({
              functionResponse: {
                id: fc.id,
                name: fc.name,
                response: {
                  error: mcpResult.text || "Tool execution failed.",
                },
              },
            });
            continue;
          }

          emit({
            type: "tool_result",
            tool: fc.name,
            status: "done",
            summary: `${fc.name} completed`,
            data: dataPayload,
          });

          if (fc.name === "add_to_cart" && dataPayload) {
            emit({ type: "cart_updated", cart: dataPayload });
          } else if (fc.name === "preview_order" && dataPayload) {
            emit({ type: "preview_ready", preview: dataPayload });
          } else if (fc.name === "place_order" && dataPayload) {
            emit({ type: "order_placed", order: dataPayload });
          }

          if (fc.name === "search_restaurants") {
            const totalMatches =
              dataPayload &&
              typeof dataPayload === "object" &&
              typeof (dataPayload as Record<string, unknown>).total_matches ===
                "number"
                ? ((dataPayload as Record<string, unknown>)
                    .total_matches as number)
                : -1;
            if (totalMatches === 0) {
              consecutiveEmptySearches += 1;
            } else {
              consecutiveEmptySearches = 0;
            }
          }

          const outputForModel = CATALOG_TOOLS.has(fc.name)
            ? wrapCatalogData(fc.name, dataPayload ?? mcpResult.text)
            : (dataPayload ?? mcpResult.text);

          const fnResp: Record<string, unknown> = { output: outputForModel };
          if (isDuplicateSearch || consecutiveEmptySearches >= 2) {
            fnResp.system_note =
              "Repeated or consecutive empty search detected. Stop repeating narrow search_restaurants calls; either run ONE broad city search (only city and diet) or answer the user directly explaining what is unavailable and suggesting safe alternatives.";
          }

          responseParts.push({
            functionResponse: {
              id: fc.id,
              name: fc.name,
              response: fnResp,
            },
          });
        } catch (err) {
          const msg =
            err instanceof Error ? err.message : "MCP tool call failed.";
          emit({
            type: "tool_result",
            tool: fc.name,
            status: "error",
            summary: msg,
          });
          responseParts.push({
            functionResponse: {
              id: fc.id,
              name: fc.name,
              response: { error: msg },
            },
          });
        }
      }

      contents.push({ role: "user", parts: responseParts });
    }

    // Final tool-free summary pass so the user receives a grounded answer instead of a raw loop error
    contents.push({
      role: "user",
      parts: [
        {
          text: "Do not call any more tools. Based strictly on the catalog results already gathered above, give a clear, helpful final response to the user (explaining unavailability if nothing matched, or summarizing safe alternatives and any > ₹2,000 confirmation requirement).",
        },
      ],
    });
    await runStreamWithRetry(false);
    emit({ type: "done" });
  }
}
