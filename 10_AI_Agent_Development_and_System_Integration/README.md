# Phase 10 — AI Agent Development & System Integration

Because Next.js (`@/*` TypeScript path aliases and Vercel serverless `/api/chat`) requires AI orchestration modules to live inside the `frontend/src/` tree, the live Phase 10 implementation resides in:
- **AI Providers & Guardrails:** `../05_Frontend_Development/frontend/src/lib/ai/` (`types.ts`, `guardrails.ts`, `providers/gemini.ts`, `providers/claude.ts`)
- **MCP Streamable HTTP Client:** `../05_Frontend_Development/frontend/src/lib/mcp/client.ts`
- **Chat BFF Orchestrator Route:** `../05_Frontend_Development/frontend/src/app/api/chat/route.ts`
