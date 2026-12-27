# Phase 10 — AI Agent Development & System Integration

Because Next.js (`@/*` TypeScript path aliases and Vercel serverless `/api/chat`) requires AI orchestration modules to live inside the `frontend/src/` tree, the live Phase 10 implementation resides in:

- **AI Providers & Guardrails (`05_Frontend_Development/frontend/src/lib/ai/`):**
  - `types.ts` — Modular `LLMProvider` interface and typed SSE event contract (`token`, `tool_start`, `tool_result`, `cart_updated`, `preview_ready`, `order_placed`, `confirmation_required`, `error`, `done`).
  - `providers/gemini.ts` — Google Gemini (`gemini-3.5-flash-lite`) streaming orchestrator with MCP function calling, duplicate/empty-search stopping, `retryDelay`-aware transient recovery for read-only LLM calls, and bounded tool rounds.
  - `providers/claude.ts` — Optional `@anthropic-ai/sdk` provider (`LLM_PROVIDER=claude`).
  - `guardrails.ts` — Wraps untrusted catalog text in `<catalog_data trust="untrusted_data">` delimiters and enforces `validatePlaceOrderGuardrail` (explicit UI confirmation + exact `confirmed_grand_total_paise` above ₹2,000).
- **MCP Streamable HTTP Client (`05_Frontend_Development/frontend/src/lib/mcp/client.ts`):**
  - Connects to `MCP_SERVER_URL/mcp` using `@modelcontextprotocol/sdk` (`StreamableHTTPClientTransport`) with Bearer JWT propagation for all **8 official MCP tools**.
- **Chat BFF Orchestrator Route (`05_Frontend_Development/frontend/src/app/api/chat/route.ts`):**
  - Authenticates the user against the Commerce Backend, loads user profile/cart/preview state, and streams SSE events to `/chat`.
- **Conversational UX & Safety Integrations (`05_Frontend_Development/frontend/src/`):**
  - **Voice Input (`lib/use-voice-input.ts`, `components/chat/ChatWorkspace.tsx`):** Browser Web Speech API (`SpeechRecognition`) microphone input with listening animation, editable transcript, stop control, and permission/unsupported-browser handling.
  - **AI Voice Responses (`lib/use-speech-synthesis.ts`, `components/chat/ChatMessageBubble.tsx`):** Per-message speaker play/stop button using browser `SpeechSynthesis` with natural English voice selection.
  - **Smart Suggested Prompts (`components/chat/ChatWorkspace.tsx`):** Clickable `SMART_PROMPT_CHIPS` below the chat input for vegetarian restaurants, Jain food, budget meals (`< ₹250`), restaurant discovery, and order tracking.
  - **Visual Food Cards & Inline Live Order Tracker (`components/FoodVisual.tsx`, `components/chat/ChatMessageBubble.tsx`):** Verified local SVG cuisine/dish illustrations with warm fallback placeholders, authenticated `Add to Cart` buttons respecting safety/availability rules, and an inline 5-stage `trackedOrder` card linking to `/orders/[id]`.
