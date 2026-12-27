import Anthropic from "@anthropic-ai/sdk";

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

const MAX_TOOL_ROUNDS = 8;
const CATALOG_TOOLS = new Set(["search_restaurants", "get_menu"]);

export class ClaudeProvider implements LLMProvider {
  readonly providerName = "claude";

  async runTurn(
    input: LLMRunTurnInput,
    emit: (event: LLMStreamEvent) => void
  ): Promise<void> {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      emit({
        type: "error",
        error_code: "MISSING_API_KEY",
        message:
          "ANTHROPIC_API_KEY is not configured on the server. Add it to frontend/.env.local.",
      });
      emit({ type: "done" });
      return;
    }

    const model = process.env.CLAUDE_MODEL || "claude-sonnet-4-5";
    const client = new Anthropic({ apiKey });
    const systemPrompt = buildGenieSystemPrompt(input.userProfile);

    const anthropicTools: Anthropic.Tool[] = input.tools.map((t) => ({
      name: t.name,
      description: t.description,
      input_schema: t.inputSchema as Anthropic.Tool.InputSchema,
    }));

    const conversation: Anthropic.MessageParam[] = input.messages.map((m) => ({
      role: m.role,
      content: m.content,
    }));

    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      const stream = client.messages.stream({
        model,
        max_tokens: 1500,
        system: systemPrompt,
        tools: anthropicTools,
        messages: conversation,
      });

      stream.on("text", (delta) => {
        if (delta) {
          emit({ type: "token", text: delta });
        }
      });

      const finalMessage = await stream.finalMessage();
      conversation.push({
        role: "assistant",
        content: finalMessage.content,
      });

      const toolUses = finalMessage.content.filter(
        (block): block is Anthropic.ToolUseBlock => block.type === "tool_use"
      );

      if (toolUses.length === 0) {
        emit({ type: "done" });
        return;
      }

      const toolResults: Anthropic.ToolResultBlockParam[] = [];

      for (const toolUse of toolUses) {
        const rawArgs =
          toolUse.input && typeof toolUse.input === "object"
            ? (toolUse.input as Record<string, unknown>)
            : {};

        emit({
          type: "tool_start",
          tool: toolUse.name,
          arguments: rawArgs,
        });

        let execArgs = rawArgs;

        // Code-level interception for place_order
        if (toolUse.name === "place_order") {
          const guard = validatePlaceOrderGuardrail(
            rawArgs,
            input.explicitConfirmation
          );
          if (!guard.allowed) {
            emit({
              type: "tool_result",
              tool: toolUse.name,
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
            toolResults.push({
              type: "tool_result",
              tool_use_id: toolUse.id,
              is_error: true,
              content: JSON.stringify({
                error_code: guard.errorCode,
                message: guard.message,
              }),
            });
            continue;
          }
          execArgs = guard.sanitizedArgs ?? rawArgs;
        }

        try {
          const mcpResult = await input.mcpClient.callTool(
            toolUse.name,
            execArgs
          );
          const dataPayload = mcpResult.structuredContent;

          if (mcpResult.isError) {
            emit({
              type: "tool_result",
              tool: toolUse.name,
              status: "error",
              summary: mcpResult.text || "Tool execution failed.",
            });
            toolResults.push({
              type: "tool_result",
              tool_use_id: toolUse.id,
              is_error: true,
              content: mcpResult.text || "Tool execution failed.",
            });
            continue;
          }

          emit({
            type: "tool_result",
            tool: toolUse.name,
            status: "done",
            summary: `${toolUse.name} completed`,
            data: dataPayload,
          });

          if (toolUse.name === "add_to_cart" && dataPayload) {
            emit({ type: "cart_updated", cart: dataPayload });
          } else if (toolUse.name === "preview_order" && dataPayload) {
            emit({ type: "preview_ready", preview: dataPayload });
          } else if (toolUse.name === "place_order" && dataPayload) {
            emit({ type: "order_placed", order: dataPayload });
          }

          const contentForLlm = CATALOG_TOOLS.has(toolUse.name)
            ? wrapCatalogData(toolUse.name, dataPayload ?? mcpResult.text)
            : JSON.stringify(dataPayload ?? mcpResult.text);

          toolResults.push({
            type: "tool_result",
            tool_use_id: toolUse.id,
            content: contentForLlm,
          });
        } catch (err) {
          const msg =
            err instanceof Error ? err.message : "MCP tool call failed.";
          emit({
            type: "tool_result",
            tool: toolUse.name,
            status: "error",
            summary: msg,
          });
          toolResults.push({
            type: "tool_result",
            tool_use_id: toolUse.id,
            is_error: true,
            content: msg,
          });
        }
      }

      conversation.push({
        role: "user",
        content: toolResults,
      });
    }

    emit({
      type: "error",
      error_code: "MAX_TOOL_ROUNDS_EXCEEDED",
      message: "Reached maximum tool execution rounds for this turn.",
    });
    emit({ type: "done" });
  }
}
