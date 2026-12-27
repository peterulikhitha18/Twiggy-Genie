# Twiggy Genie Remote MCP Server

Standalone Remote MCP Server for **Twiggy Genie** using the **Official Python MCP SDK (`mcp`)** and **Streamable HTTP** transport at `/mcp`.

## Architecture
- **Transport:** Streamable HTTP at `/mcp` (`POST`, `GET`, `DELETE`) via `MCPServer.streamable_http_app()`.
- **Authentication:** Per-user Bearer JWT authentication (`TwiggyTokenVerifier`) compatible with both user login tokens and `POST /api/eval/token` tokens. Unauthenticated or invalid requests to `/mcp` receive `401 Unauthorized`.
- **Backend Integration:** Stateless HTTP adapter (`BackendClient` using `httpx.AsyncClient`) forwarding the authenticated user's Bearer token to the **Twiggy Commerce Backend** (`BACKEND_BASE_URL`) without duplicating commerce, pricing, or safety logic.
- **Health Endpoints:**
  - `GET /health` — MCP server liveness check.
  - `GET /ready` — Readiness check verifying connectivity to the Commerce Backend.

## Setup (Local)
```powershell
cd mcp_server
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env
.\.venv\Scripts\uvicorn.exe app.main:app --host 127.0.0.1 --port 8001
```

## Running Tests
```powershell
cd mcp_server
.\.venv\Scripts\pytest.exe -v
```
