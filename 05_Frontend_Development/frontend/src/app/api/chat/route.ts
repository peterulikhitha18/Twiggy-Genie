import { NextRequest } from "next/server";

import { ClaudeProvider } from "@/lib/ai/providers/claude";
import { GeminiProvider } from "@/lib/ai/providers/gemini";
import type {
  ChatTurnMessage,
  ExplicitOrderConfirmation,
  LLMProvider,
  LLMStreamEvent,
} from "@/lib/ai/types";
import { MCPClientError, TwiggyMCPClient } from "@/lib/mcp/client";
import type { UserProfile } from "@/lib/types";

function getServerBackendUrl(): string {
  return (
    process.env.BACKEND_BASE_URL ||
    process.env.NEXT_PUBLIC_BACKEND_URL ||
    "http://127.0.0.1:8000"
  ).replace(/\/$/, "");
}

function getLLMProvider(): LLMProvider {
  const provider = (process.env.LLM_PROVIDER || "gemini").toLowerCase();
  if (provider === "claude") {
    return new ClaudeProvider();
  }
  return new GeminiProvider();
}

export async function POST(request: NextRequest) {
  const authHeader = request.headers.get("authorization") || "";
  if (!authHeader.toLowerCase().startsWith("bearer ")) {
    return new Response(
      JSON.stringify({
        error_code: "NOT_AUTHENTICATED",
        detail: "Missing bearer token.",
      }),
      { status: 401, headers: { "Content-Type": "application/json" } }
    );
  }
  const bearerToken = authHeader.slice(7).trim();

  let body: {
    messages?: ChatTurnMessage[];
    explicitConfirmation?: ExplicitOrderConfirmation | null;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return new Response(
      JSON.stringify({ error_code: "INVALID_JSON", detail: "Invalid JSON body." }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  const messages = Array.isArray(body.messages) ? body.messages : [];
  if (messages.length === 0) {
    return new Response(
      JSON.stringify({
        error_code: "EMPTY_MESSAGES",
        detail: "At least one chat message is required.",
      }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  // Verify user identity and fetch authoritative profile from Commerce Backend
  let userProfile: UserProfile;
  try {
    const profResp = await fetch(`${getServerBackendUrl()}/api/v1/users/me`, {
      headers: {
        Authorization: `Bearer ${bearerToken}`,
        Accept: "application/json",
      },
    });
    if (profResp.status === 401) {
      return new Response(
        JSON.stringify({
          error_code: "INVALID_TOKEN",
          detail: "Invalid or expired authentication token.",
        }),
        { status: 401, headers: { "Content-Type": "application/json" } }
      );
    }
    if (!profResp.ok) {
      return new Response(
        JSON.stringify({
          error_code: "BACKEND_ERROR",
          detail: "Unable to load authenticated user profile.",
        }),
        { status: 502, headers: { "Content-Type": "application/json" } }
      );
    }
    userProfile = (await profResp.json()) as UserProfile;
  } catch {
    return new Response(
      JSON.stringify({
        error_code: "BACKEND_UNAVAILABLE",
        detail: "Twiggy Commerce Backend is unreachable.",
      }),
      { status: 503, headers: { "Content-Type": "application/json" } }
    );
  }

  const encoder = new TextEncoder();
  const mcpClient = new TwiggyMCPClient(bearerToken);
  const llmProvider = getLLMProvider();

  const stream = new ReadableStream({
    async start(controller) {
      const emit = (event: LLMStreamEvent) => {
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify(event)}\n\n`)
        );
      };

      try {
        const tools = await mcpClient.listTools();
        await llmProvider.runTurn(
          {
            messages,
            userProfile,
            mcpClient,
            tools,
            explicitConfirmation: body.explicitConfirmation,
          },
          emit
        );
      } catch (err) {
        const code =
          err instanceof MCPClientError ? err.code : "ORCHESTRATOR_ERROR";
        const message =
          err instanceof Error
            ? err.message
            : "An unexpected error occurred in the AI orchestrator.";
        emit({ type: "error", error_code: code, message });
        emit({ type: "done" });
      } finally {
        await mcpClient.close();
        controller.close();
      }
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
