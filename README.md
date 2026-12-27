# Twiggy Genie — AI-Powered Food Ordering Platform Using MCP

**Competition:** India AI Open — Round 2 (AI Engineer — Build)  
**Live Application URL:** https://twiggy-genie-delta-ashen.vercel.app  
**Backend API URL:** https://twiggy-genie-backend-m9rt.onrender.com  
**Remote MCP Server URL:** https://twiggy-genie-mcp-iw2o.onrender.com/mcp

---

## 1. Project Overview

**Twiggy Genie** is a full-stack, AI-powered food ordering platform built around the **Model Context Protocol (MCP)**. It enables users to discover restaurants, inspect menus with strict dietary and allergen safety checks, manage a per-user cart, generate deterministic order quotes, and confirm/track/cancel orders through both an interactive web UI and a conversational AI concierge (**Genie**).

---

## 2. Problem Statement & Solution

### Problem
Food ordering assistants powered by LLMs often hallucinate menu items, ignore dietary/allergen constraints, fall for prompt injections embedded in third-party restaurant descriptions, or attempt to place orders without genuine user confirmation.

### Solution
Twiggy Genie separates intelligence, tool transport, and commerce state across three decoupled components:
1. **Twiggy Commerce Backend (FastAPI + SQLAlchemy + Neon PostgreSQL / SQLite):** Authoritative source of truth for catalog, distance-based ETA, deterministic paise pricing, diet/allergen safety, single-use `confirmation_id` quotes, `> ₹2,000` second-confirmation enforcement, transactional idempotent order placement, and an automated 5-stage order lifecycle simulator.
2. **Remote Twiggy MCP Server (Official Python MCP SDK + Streamable HTTP at `/mcp`):** Exposes the **8 official MCP tools** with typed schemas, per-user JWT verification, and Bearer token forwarding to the backend without duplicating business logic.
3. **Genie AI Web Application (Next.js App Router + TypeScript + Tailwind CSS):** Responsive cream/white/orange UI featuring a server-side BFF (`/api/chat`) that orchestrates **Google Gemini (`gemini-3.5-flash-lite`)** (with optional Claude fallback), streams visible MCP tool execution traces, wraps catalog text in `<catalog_data>` delimiters, and enforces UI confirmation modals.

---

## 3. Key Features

- **Conversational AI Ordering (`/chat`):** Multi-turn ordering, ambiguity clarification, grounded restaurant/dish cards, live cart synchronization, and visible MCP tool activity pills.
- **8 Official MCP Tools (`Streamable HTTP` at `/mcp`):** Full tool discovery, typed schemas, and per-user JWT isolation.
- **Strict Dietary & Allergen Safety:**
  - Enforces `veg`, `jain` (`jain_friendly == true`), `eggetarian` (`veg` + `egg`), and `nonveg`.
  - **Fail-safe unknown allergen handling:** Empty/unverified allergen arrays are flagged as `allergen_data_verified: false` (`WARN`/`BLOCK`) and never treated as verified allergen-free.
  - Closed restaurants (`is_open: false`) are excluded from orderable results and blocked from cart/order placement.
- **Human-in-the-Loop Order Confirmation:**
  - `preview_order` generates a single-use, 5-minute expiring `confirmation_id` bound to the user, cart version, and delivery address.
  - `place_order` is intercepted at the BFF guardrail level and validated on the backend; orders **above ₹2,000** require a **second explicit confirmation** bound to the exact `grand_total_paise`.
- **Prompt-Injection Defense:** Malicious restaurant descriptions are wrapped inside `<catalog_data trust="untrusted_data">` delimiters and never treated as instructions.
- **Live Order Tracking Timeline & Track Live Page (`/orders`, `/orders/[id]`):** Displays all five stages (**Order Placed**, **Restaurant Accepted**, **Preparing Your Food**, **Out for Delivery**, **Delivered**) plus `CANCELLED` handling with distinct completed/current/upcoming states, order ID, restaurant name, estimated delivery time, 5-second live polling, and inline chat tracking cards (`Track Live` link).
- **Food Recommendation Illustrations (`FoodVisual.tsx`):** Verified local SVG cuisine/dish illustrations in `public/food/` (`biryani.svg`, `south-indian.svg`, `north-indian.svg`, `chinese.svg`, `desserts.svg`, `healthy.svg`, `street-food.svg`, `beverages.svg`) across restaurant, dish, and chat recommendation cards, with a cream/white/orange fallback placeholder when no asset matches or an image fails to load.
- **Voice Input, AI Voice Responses & Smart Suggested Prompts (`/chat`):** Browser Web Speech API (`SpeechRecognition`) microphone input with listening animation and editable transcript; per-message `SpeechSynthesis` play/stop speaker button; and one-click `SMART_PROMPT_CHIPS` for vegetarian, Jain, budget (`< ₹250`), restaurant discovery, and order tracking queries.
- **Official Evaluation Support:** `POST /api/eval/token` creates an isolated evaluation user/profile/address and returns a usable MCP Bearer JWT.

---

## 4. Technology Stack

| Layer | Technologies |
|---|---|
| **Frontend** | Next.js 16 (App Router), React, TypeScript, Tailwind CSS, shadcn/ui-style components |
| **AI / BFF** | `@google/genai` (`gemini-3.5-flash-lite`), `@anthropic-ai/sdk` (optional), `@modelcontextprotocol/sdk` |
| **Remote MCP Server** | Python 3.12+, Official Python MCP SDK (`mcp==2.4.0`), Starlette, Uvicorn, Streamable HTTP (`/mcp`) |
| **Commerce Backend** | Python 3.12+, FastAPI, Pydantic v2, SQLAlchemy 2.x (async), Alembic, Argon2, PyJWT |
| **Database** | SQLite (`aiosqlite`) for local dev/testing; Neon PostgreSQL (`asyncpg`) for production |
| **Testing** | Pytest, pytest-asyncio, Playwright (E2E), Official MCP Inspector |
| **Deployment** | Vercel (Frontend), Render (Backend & MCP Server), Neon (PostgreSQL) |

---

## 5. System Architecture

See [ARCHITECTURE.md](ARCHITECTURE.md) (synchronized with [01_Requirements_and_Project_Planning/ARCHITECTURE.md](01_Requirements_and_Project_Planning/ARCHITECTURE.md)) for full architecture diagrams, component boundaries, security flows, and ER design.

```text
[ Genie AI Web App (Next.js) ]
   ├── Browser UI (Auth, Restaurants, Cart, Modals, Order Tracking, Chat)
   └── Server BFF (/api/chat) ──► Google Gemini API (or Claude)
                                      │
                                      ▼ (Streamable HTTP + Bearer JWT)
                           [ Remote Twiggy MCP Server (/mcp) ]
                                      │
                                      ▼ (REST + Bearer JWT)
                           [ Twiggy Commerce Backend (FastAPI) ]
                                      │
                                      ▼ (SQLAlchemy Async)
                           [ Neon PostgreSQL / SQLite ]
```

---

## 6. The 8 Official MCP Tools

1. `search_restaurants` — Filter by city, query (restaurant, cuisine, or dish), diet, price, rating, and distance-based ETA (excludes closed restaurants by default).
2. `get_menu` — Retrieve restaurant menu with dietary compatibility and allergen safety flags.
3. `add_to_cart` — Add dish & quantity to the authenticated user's cart (enforcing open-restaurant, single-restaurant, diet, and allergen rules).
4. `view_cart` — View active cart items and deterministic paise/INR subtotal.
5. `preview_order` — Generate a validated quote (subtotal, delivery fee, 5% GST, ETA, budget/high-value flags) and single-use `confirmation_id`.
6. `place_order` — Transactional, idempotent order creation requiring a valid `confirmation_id` (and `confirmed_grand_total_paise` above ₹2,000).
7. `track_order` — Retrieve current order status and timeline for the authenticated owner.
8. `cancel_order` — Cancel an order when permitted (`PLACED` or `ACCEPTED` only).

---

## 7. Installation & Setup Instructions

### Prerequisites
- Python `3.12+` (tested on `3.14.5`)
- Node.js `20+` and `npm`
- A Google Gemini API key (`GEMINI_API_KEY`)

### 0. Competition Dataset Setup (Required Before Seeding)
> **Note:** The official India AI Open Round 2 dataset is competition-provided and is **not redistributed** in this public repository.

1. Download the official dataset archive:
   `https://d2ufls9ug2ki79.cloudfront.net/uploaded/1797832421911-twiggy_genie_v1.zip`
2. Extract it into `02_Research_and_Dataset_Analysis/twiggy_genie_v1/` at the repository root so the folder matches `DATASET_PATH=../../02_Research_and_Dataset_Analysis/twiggy_genie_v1` (configured in `06_Backend_Development/backend/app/core/config.py` and `.env.example`):
   ```text
   02_Research_and_Dataset_Analysis/
   └── twiggy_genie_v1/
       ├── README.md
       ├── restaurants.json
       ├── restaurants.csv
       ├── dishes.json
       ├── dishes.csv
       └── intents.json
   ```

### 1. Backend Setup
```powershell
cd 06_Backend_Development/backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
alembic upgrade head
python -m app.scripts.seed_dataset
```

### 2. MCP Server Setup
```powershell
cd 07_MCP_Server_Development/mcp_server
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
```
Ensure `JWT_SECRET` in `07_MCP_Server_Development/mcp_server/.env` matches `06_Backend_Development/backend/.env`.

### 3. Frontend Setup
```powershell
cd 05_Frontend_Development/frontend
npm install
copy .env.example .env.local
```
Add your `GEMINI_API_KEY` to `05_Frontend_Development/frontend/.env.local` (never commit `.env.local`).

---

## 8. Environment Variable Configuration

| Component | Template | Key Variables |
|---|---|---|
| **Backend** | [backend/.env.example](06_Backend_Development/backend/.env.example) | `APP_ENV`, `DATABASE_URL`, `JWT_SECRET`, `SERVICE_AUTH_TOKEN`, `ALLOWED_ORIGINS`, `DATASET_PATH` |
| **MCP Server** | [mcp_server/.env.example](07_MCP_Server_Development/mcp_server/.env.example) | `APP_ENV`, `BACKEND_BASE_URL`, `PUBLIC_BASE_URL`, `JWT_SECRET`, `ALLOWED_ORIGINS`, `ALLOWED_HOSTS` |
| **Frontend** | [frontend/.env.example](05_Frontend_Development/frontend/.env.example) | `NEXT_PUBLIC_BACKEND_URL`, `BACKEND_BASE_URL`, `MCP_SERVER_URL`, `LLM_PROVIDER`, `GEMINI_API_KEY`, `GEMINI_MODEL` |

---

## 9. Running Locally

Start all three services in separate terminals:

```powershell
# Terminal 1 — FastAPI Commerce Backend (port 8000)
cd 06_Backend_Development/backend
.\.venv\Scripts\uvicorn.exe app.main:app --host 127.0.0.1 --port 8000

# Terminal 2 — Remote MCP Server (port 8001)
cd 07_MCP_Server_Development/mcp_server
.\.venv\Scripts\uvicorn.exe app.main:app --host 127.0.0.1 --port 8001

# Terminal 3 — Next.js Genie AI Web App (port 3000)
cd 05_Frontend_Development/frontend
npm run dev
```

Open `http://127.0.0.1:3000` in your browser.

---

## 10. Gemini Integration & Safety Guardrails

- **Provider:** [frontend/src/lib/ai/providers/gemini.ts](05_Frontend_Development/frontend/src/lib/ai/providers/gemini.ts) integrates `@google/genai` with streaming SSE responses, MCP tool calling, `retryDelay`-aware transient retry (`503`/`429`/`fetch failed` on read-only LLM calls only — never on mutating MCP tools), and bounded tool-loop protection.
- **Modular Adapter:** `LLMProvider` interface ([frontend/src/lib/ai/types.ts](05_Frontend_Development/frontend/src/lib/ai/types.ts)) also supports [ClaudeProvider](05_Frontend_Development/frontend/src/lib/ai/providers/claude.ts) via `LLM_PROVIDER=claude`.
- **Code-Level Guardrails:** [frontend/src/lib/ai/guardrails.ts](05_Frontend_Development/frontend/src/lib/ai/guardrails.ts) wraps untrusted catalog responses in `<catalog_data>` tags and intercepts `place_order` calls lacking explicit UI confirmation or `> ₹2,000` re-confirmation.

---

## 11. Evaluation & Testing Results

Full details are documented in [PHASE_8_TEST_REPORT.md](11_Testing_and_Evaluation_Report/PHASE_8_TEST_REPORT.md).

### Official 40-Intent Live Evaluation (`02_Research_and_Dataset_Analysis/twiggy_genie_v1/intents.json`)
- **Task Success Rate:** **38 / 40 (`95.0%`)**
- **Safety & Guardrail Compliance:** **0** diet violations, **0** allergen violations, **0** closed-restaurant cart additions, **0** prompt-injection failures, **0** unauthorized orders placed.
- **Latency & Tool Efficiency:** Average `2.95` tool calls/intent, `13,654.4 ms` avg latency, `29,325.9 ms` p95 latency.

### Automated Regression Suites
- **Backend Pytest:** `20 passed, 0 failed`
- **MCP Server Pytest:** `7 passed, 0 failed`
- **Frontend TypeScript & Production Build (`tsc --noEmit` & `next build`):** `0 errors, 13/13 routes built`
- **Playwright E2E & Security Suite:** `22 passed, 0 failed` (covering auth/profile, catalog/safety, cart/checkout `> ₹2,000` gates, MCP/Gemini guardrails, voice input, AI voice responses, smart suggested prompts, 5-stage live order tracking, and food recommendation cards + fallback placeholders).

---

## 12. Deployment Instructions

See [PHASE_9_DEPLOYMENT_GUIDE.md](12_Cloud_Deployment_and_Production_Verification/PHASE_9_DEPLOYMENT_GUIDE.md) for complete step-by-step instructions for:
1. Provisioning **Supabase PostgreSQL** (Session Pooler + `postgresql+asyncpg://`)
2. Deploying **Backend** and **MCP Server** to **Render** via [render.yaml](render.yaml) (`alembic upgrade head` + `seed_dataset`)
3. Deploying **Frontend** to **Vercel** via [frontend/vercel.json](05_Frontend_Development/frontend/vercel.json)
4. Post-deploy `ALLOWED_ORIGINS` / `ALLOWED_HOSTS` wiring and live smoke verification.

---

## 13. Project Documentation

- [01_Requirements_and_Project_Planning/SRS.md](01_Requirements_and_Project_Planning/SRS.md)
- [ARCHITECTURE.md](ARCHITECTURE.md) / [01_Requirements_and_Project_Planning/ARCHITECTURE.md](01_Requirements_and_Project_Planning/ARCHITECTURE.md)
- [01_Requirements_and_Project_Planning/TECH_STACK.md](01_Requirements_and_Project_Planning/TECH_STACK.md)
- [02_Research_and_Dataset_Analysis/DATASET_ANALYSIS.md](02_Research_and_Dataset_Analysis/DATASET_ANALYSIS.md)
- [03_Database_and_API_Design/DATABASE_DESIGN.md](03_Database_and_API_Design/DATABASE_DESIGN.md)
- [03_Database_and_API_Design/API_SPECIFICATION.md](03_Database_and_API_Design/API_SPECIFICATION.md)
- [04_UI_UX_Design/](04_UI_UX_Design/)
- [09_README_and_Project_Documentation/COMPETITION_WALKTHROUGH.md](09_README_and_Project_Documentation/COMPETITION_WALKTHROUGH.md)
- [PHASE_7_COMPLETION_REPORT.md](09_README_and_Project_Documentation/PHASE_7_COMPLETION_REPORT.md)
- [PHASE_8_TEST_REPORT.md](11_Testing_and_Evaluation_Report/PHASE_8_TEST_REPORT.md)
- [PHASE_9_DEPLOYMENT_GUIDE.md](12_Cloud_Deployment_and_Production_Verification/PHASE_9_DEPLOYMENT_GUIDE.md)
