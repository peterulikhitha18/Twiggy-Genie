import type { UserProfile } from "@/lib/types";
import type { MCPToolDefinition, TwiggyMCPClient } from "@/lib/mcp/client";

export type OfficialMcpToolName =
  | "search_restaurants"
  | "get_menu"
  | "add_to_cart"
  | "view_cart"
  | "preview_order"
  | "place_order"
  | "track_order"
  | "cancel_order";

export interface ChatTurnMessage {
  role: "user" | "assistant";
  content: string;
}

export interface ExplicitOrderConfirmation {
  confirmed: boolean;
  confirmation_id: string;
  requires_high_value_reconfirmation?: boolean;
  grand_total_paise?: number;
  confirmed_grand_total_paise?: number;
}

export type LLMStreamEvent =
  | { type: "token"; text: string }
  | { type: "tool_start"; tool: string; arguments: Record<string, unknown> }
  | {
      type: "tool_result";
      tool: string;
      status: "done" | "error";
      summary: string;
      data?: Record<string, unknown>;
    }
  | { type: "cart_updated"; cart: Record<string, unknown> }
  | { type: "preview_ready"; preview: Record<string, unknown> }
  | { type: "order_placed"; order: Record<string, unknown> }
  | {
      type: "confirmation_required";
      message: string;
      confirmation_id?: string;
    }
  | { type: "error"; error_code: string; message: string }
  | { type: "done" };

export interface LLMRunTurnInput {
  messages: ChatTurnMessage[];
  userProfile: UserProfile;
  mcpClient: TwiggyMCPClient;
  tools: MCPToolDefinition[];
  explicitConfirmation?: ExplicitOrderConfirmation | null;
}

export interface LLMProvider {
  readonly providerName: string;
  runTurn(
    input: LLMRunTurnInput,
    emit: (event: LLMStreamEvent) => void
  ): Promise<void>;
}
