# Phase 9 — Production Deployment Guide (Twiggy Genie)

**Architecture:**
- **Database:** Neon PostgreSQL (`neondb`, live production — migrated from initial Supabase setup)
- **Commerce Backend:** FastAPI on Render (`twiggy-genie-backend`, `rootDir: 06_Backend_Development/backend`)
- **Remote MCP Server:** Starlette + Official Python MCP SDK (Streamable HTTP `/mcp`) on Render (`twiggy-genie-mcp`, `rootDir: 07_MCP_Server_Development/mcp_server`)
- **Genie AI Web App:** Next.js App Router on Vercel (`05_Frontend_Development/frontend`)

> **Security Rule:** Never commit `.env`, `.env.local`, database passwords, `JWT_SECRET`, or `GEMINI_API_KEY` to GitHub. `.gitignore` already excludes `.env` and `.env.*` (except `.env.example`).

---

## Step 1 — Supabase PostgreSQL Setup (Do This First)

1. **Create a Supabase Project:**
   - Sign in at [supabase.com](https://supabase.com) and click **New Project**.
   - Choose an organization, enter a project name (e.g., `twiggy-genie-prod`), set a strong **Database Password** (save it in a password manager — avoid `@`, `/`, `?`, `#`, `%` in the password or URL-encode them), and pick a region close to your Render region (e.g., **Singapore** or **Mumbai** if available, or **US East** matching Render).
   - Wait 1–2 minutes for the database to finish provisioning.

2. **Copy the Session Pooler Connection String:**
   - In the Supabase dashboard, click **Connect** (top bar) → **Connection string** → select **Session pooler** (port **`5432`**).
   - > **Why Session Pooler (port `5432`)?** Render's free/starter Python instances use IPv4, whereas Supabase's Direct connection often requires IPv6. Session Pooler supports IPv4 *and* SQLAlchemy `asyncpg` prepared statements cleanly.
   - Copy the URI. It will look like:
     ```text
     postgresql://postgres.<project-ref>:<YOUR_PASSWORD>@aws-0-<region>.pooler.supabase.com:5432/postgres
     ```

3. **Convert the Prefix for Async SQLAlchemy (`asyncpg`):**
   - Replace `postgresql://` with `postgresql+asyncpg://` so it becomes:
     ```text
     postgresql+asyncpg://postgres.<project-ref>:<YOUR_PASSWORD>@aws-0-<region>.pooler.supabase.com:5432/postgres
     ```
   - Keep this `DATABASE_URL` ready for Render (and local migration/seeding if you run it from your machine).

4. **Verify Migration & Seeding Compatibility:**
   - `backend/alembic/versions/8903394fb76b_initial_schema.py` is already PostgreSQL-compatible (`Uuid`, `JSONB` variant, `DateTime(timezone=True)`, `Boolean`).
   - `backend/requirements.txt` already includes `asyncpg>=0.30.0` and `alembic>=1.14.0`.

---

## Step 2 — Generate Production Secrets (Local Terminal)

Generate two strong random secrets (never reuse dev placeholders like `dev-only` or `change-me`):

```powershell
# Generate a 64-char hex JWT_SECRET (must be >= 32 chars)
python -c "import secrets; print(secrets.token_hex(32))"

# Generate a 48-char hex SERVICE_AUTH_TOKEN (must be >= 16 chars)
python -c "import secrets; print(secrets.token_hex(24))"
```

> **Important:** `JWT_SECRET` must be **identical** on both `twiggy-genie-backend` and `twiggy-genie-mcp`.

---

## Step 3 — Deploy Backend & MCP Server on Render

A Render Blueprint file (`render.yaml`) is already prepared at the repository root defining two services:
1. `twiggy-genie-backend` (`rootDir: backend`, health check: `/health`)
2. `twiggy-genie-mcp` (`rootDir: mcp_server`, health check: `/health`)

1. Push your latest code (without any `.env` or `.env.local` files) to GitHub.
2. In [Render Dashboard](https://dashboard.render.com), click **New +** → **Blueprint**, connect your GitHub repository, and select `render.yaml`.
3. Fill in the prompted `sync: false` environment variables:
   - **`twiggy-genie-backend`:**
     - `DATABASE_URL`: Your `postgresql+asyncpg://...` Supabase Session Pooler URI from Step 1.
     - `JWT_SECRET`: The 64-char secret from Step 2.
     - `SERVICE_AUTH_TOKEN`: The 48-char token from Step 2.
     - `ALLOWED_ORIGINS`: Temporarily `http://localhost:3000` (you will update this to your Vercel URL in Step 5).
   - **`twiggy-genie-mcp`:**
     - `JWT_SECRET`: **Same** 64-char secret as backend.
     - `BACKEND_BASE_URL`: Temporarily `https://twiggy-genie-backend.onrender.com` (update to the exact Render URL assigned to your backend service).
     - `PUBLIC_BASE_URL`: Your exact Render MCP URL (e.g., `https://twiggy-genie-mcp.onrender.com`).
     - `ALLOWED_ORIGINS`: Temporarily `http://localhost:3000` (update to your Vercel URL in Step 5).
     - `ALLOWED_HOSTS`: Your exact Render MCP hostname (e.g., `twiggy-genie-mcp.onrender.com`).
4. Deploy both services.
5. **Run Database Migrations & Seed the Official Dataset (One-Time):**
   - Open `twiggy-genie-backend` → **Shell** tab in Render (or run locally against the Supabase `DATABASE_URL` from `backend/`), and execute:
     ```bash
     alembic upgrade head
     python -m app.scripts.seed_dataset
     ```
   - Verify the seeder reports `120` restaurants and `3,000` dishes inserted.
6. **Verify Health Endpoints:**
   - Backend: `GET https://<your-backend>.onrender.com/health` → `{"status":"ok"}`
   - Backend DB readiness: `GET https://<your-backend>.onrender.com/ready` → `{"status":"ready"}`
   - MCP Server: `GET https://<your-mcp>.onrender.com/health` → `{"status":"ok","service":"twiggy-mcp-server","transport":"streamable-http","mcp_path":"/mcp"}`
   - MCP Readiness: `GET https://<your-mcp>.onrender.com/ready` → `{"status":"ready","backend_reachable":true}`

---

## Step 4 — Deploy Genie AI Web App on Vercel

1. In [Vercel Dashboard](https://vercel.com), click **Add New…** → **Project** and import your GitHub repository.
2. Set **Root Directory** to `frontend` (Vercel will use `frontend/vercel.json`).
3. Add **Environment Variables** in Vercel Project Settings:
   - `NEXT_PUBLIC_BACKEND_URL` = `https://<your-backend>.onrender.com` *(no trailing slash)*
   - `BACKEND_BASE_URL` = `https://<your-backend>.onrender.com`
   - `MCP_SERVER_URL` = `https://<your-mcp>.onrender.com` *(client appends `/mcp` automatically)*
   - `LLM_PROVIDER` = `gemini`
   - `GEMINI_API_KEY` = `<your-production-gemini-api-key>` *(server-side only — never prefix with `NEXT_PUBLIC_`)*
   - `GEMINI_MODEL` = `gemini-3.5-flash-lite`
4. Click **Deploy** and note your live Vercel URL (e.g., `https://twiggy-genie.vercel.app`).

---

## Step 5 — Post-Deploy Wiring & Verification

1. **Replace Localhost Origins on Render:**
   - On `twiggy-genie-backend`, update `ALLOWED_ORIGINS` to `https://<your-vercel-domain>.vercel.app`.
   - On `twiggy-genie-mcp`, update:
     - `ALLOWED_ORIGINS` = `https://<your-vercel-domain>.vercel.app` (add `,https://inspector.modelcontextprotocol.io` if testing with online MCP Inspector).
     - `ALLOWED_HOSTS` = `<your-mcp-service>.onrender.com`
     - `BACKEND_BASE_URL` = `https://<your-backend>.onrender.com`
     - `PUBLIC_BASE_URL` = `https://<your-mcp>.onrender.com`
   - Save to trigger a quick redeploy on Render.

2. **Localhost-to-Production Replacement Summary:**
   | Variable | Component | Local Value | Production Value |
   |---|---|---|---|
   | `DATABASE_URL` | Backend | `sqlite+aiosqlite:///./twiggy_genie.db` | `postgresql+asyncpg://...` (Supabase Session Pooler) |
   | `ALLOWED_ORIGINS` | Backend & MCP | `http://localhost:3000` | `https://<your-app>.vercel.app` |
   | `ALLOWED_HOSTS` | MCP Server | `127.0.0.1:*,localhost:*,[::1]:*` | `<your-mcp>.onrender.com` |
   | `BACKEND_BASE_URL` | MCP & Frontend | `http://127.0.0.1:8000` | `https://<your-backend>.onrender.com` |
   | `PUBLIC_BASE_URL` | MCP Server | `http://127.0.0.1:8001` | `https://<your-mcp>.onrender.com` |
   | `NEXT_PUBLIC_BACKEND_URL` | Frontend | `http://127.0.0.1:8000` | `https://<your-backend>.onrender.com` |
   | `MCP_SERVER_URL` | Frontend | `http://127.0.0.1:8001` | `https://<your-mcp>.onrender.com` |

3. **Live Smoke Tests (After Deploy):**
   - Sign up / log in on the Vercel URL and verify `/restaurants` loads 120 restaurants.
   - Test `POST https://<your-backend>.onrender.com/api/eval/token` returns a valid JWT.
   - Connect MCP Inspector (Streamable HTTP) to `https://<your-mcp>.onrender.com/mcp` with the JWT and verify all 8 tools appear.
   - Send a chat message in `/chat` and verify Gemini → MCP → Backend streams tool traces and grounded results.
