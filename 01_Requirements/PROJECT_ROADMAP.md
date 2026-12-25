auth, `POST /api/eval/token`, per-user isolation, distance-based ETA, guardrails, and Order FSM.
- **Implementation Tasks:**
  - `[COMPETITION MANDATORY]` Implement signup/login, user profile endpoints, and `POST /api/eval/token` (accepts `{diet, allergens, city, budget}`, creates fresh user, returns `{"token": "..."}`).
  - `[COMPETITION MANDATORY]` Implement search filters, menus, **distance-based delivery ETA**, and **closed restaurant restrictions** (`RESTAURANT_CLOSED`).
  - `[COMPETITION MANDATORY]` Implement per-user cart isolation, `preview_order` (code-level diet/allergen/budget checks, `requires_high_value_reconfirmation` for > ₹2,000, single-use `confirmation_id` with expiry), `place_order` (rejecting missing/invalid/expired `confirmation_id`), `track_order`, and `cancel_order`.# Engineering Project Roadmap
## Twiggy Genie — AI-Powered Food Ordering Platform Using MCP
**Competition:** India AI Open — Round 2  
**Document Version:** 1.2.0  
**Basis:** [SRS.md](SRS.md) (v1.1.0) | [ARCHITECTURE.md](ARCHITECTURE.md) (v1.2.0) | [TECH_STACK.md](TECH_STACK.md) (v1.2.0)  
**Team:** Solo Student Developer (AI-assisted workflow with Claude & coding assistants)  
**Final Deadline:** 27 December 2026, 11:59 PM IST  
**Last Updated:** 2026-12-22  

---

> **Execution Strategy & Tagging Legend:**  
> With a **5.5-day window (Dec 22 – Dec 27, 2026)** for a solo beginner developer, this roadmap prioritizes a **working, tested, deployed three-component MVP** over unnecessary complexity. GitHub setup and cloud provisioning start early (Days 1–2) to avoid last-day surprises.
> - **`[COMPETITION MANDATORY]`** — Official India AI Open Round 2 requirement.  
> - **`[DESIGN DECISION]`** — Our engineering/stack choice (FastAPI, Next.js, Claude API, Supabase, Vercel, Render, Pytest, Playwright); not assumed as competition-mandated.  
> - **`[OPTIONAL]`** — Value-add enhancement deferred to Phase 10 and built **only** after the deployed MVP passes all mandatory checks.

---

## Parallel Execution & Critical Path

```mermaid
flowchart LR
    P1["1. Requirements & Planning + Git Init"] --> P2["2. Research & Dataset Analysis"]
    P2 --> P3["3. Database & API Design"]
    P2 --> P4["4. UI/UX Design"]
    P3 --> P5["5. Backend Development"]
    P4 --> P7["7. AI Agent & Frontend Dev"]
    P5 --> P6["6. MCP Server Development"]
    P5 --> P7
    P6 --> P8["8. Integration & Testing"]
    P7 --> P8
    P8 --> P9["9. Deployment & Documentation"]
    P9 --> P10["10. Maintenance & Enhancement"]
```

---

## Phase 1: Requirements Analysis & Project Planning
- **Dependencies:** None.
- **Objectives:** Align all planning docs with official India AI Open Round 2 requirements and initialize the GitHub repository early.
- **Implementation Tasks:**
  - `[COMPETITION MANDATORY]` Align `SRS.md` with the 8 official MCP tools, `POST /api/eval/token`, 120-restaurant/6-city/3,000-dish dataset, 40 official intents, `PLACED` → `ACCEPTED` → `PREPARING` → `OUT_FOR_DELIVERY` → `DELIVERED` lifecycle, and > ₹2,000 re-confirmation rule.
  - `[DESIGN DECISION]` Align `ARCHITECTURE.md`, `TECH_STACK.md`, and `PROJECT_ROADMAP.md` inside `01_Requirements/`.
  - `[COMPETITION MANDATORY]` Initialize public GitHub repository with `.gitignore` (blocking `.env` and secrets) and base directories (`backend/`, `mcp_server/`, `frontend/`, `eval/`).
- **Technologies:** Markdown, Mermaid, Git, GitHub.
- **Deliverables:** `01_Requirements/SRS.md`, `01_Requirements/ARCHITECTURE.md`, `01_Requirements/TECH_STACK.md`, `01_Requirements/PROJECT_ROADMAP.md`, initialized GitHub repo.
- **Acceptance Criteria:** All 4 planning docs are 100% consistent with official requirements; repo is live on GitHub with `.gitignore`.
- **Completion Checklist:**
  - [x] `SRS.md`, `ARCHITECTURE.md`, `TECH_STACK.md`, `PROJECT_ROADMAP.md` aligned to official Round 2 spec.
  - [ ] Public GitHub repository initialized and pushed.

---

## Phase 2: Research & Dataset Analysis
- **Dependencies:** Phase 1, Official Dataset Pack (120 restaurants, 6 cities, 3,000 dishes, 40 intents).
- **Objectives:** Inspect the actual dataset files and 40 official intents so ingestion uses real fields and preserves malicious descriptions for prompt-injection testing.
- **Implementation Tasks:**
  - `[COMPETITION MANDATORY]` Profile the official dataset (120 restaurants across 6 cities, 3,000 dishes) for exact column names, coordinates/distance fields, open/closed flags, `diet` (`veg`, `jain`, `eggetarian`, `nonveg`), and `allergens`.
  - `[COMPETITION MANDATORY]` Verify and preserve malicious restaurant descriptions verbatim in the dataset mapping so prompt-injection guardrails can be tested authentically.
  - `[COMPETITION MANDATORY]` Load and inspect the **40 official sample intents** and their expected outcomes.
- **Technologies:** Python (CSV/JSON/Pandas), Markdown.
- **Deliverables:** Verified dataset field mapping, 40-intent benchmark manifest.
- **Acceptance Criteria:** All 120 restaurants, 6 cities, 3,000 dishes, and 40 intents profiled; zero fabricated fields.
- **Completion Checklist:**
  - [ ] Dataset columns and values profiled.
  - [ ] Malicious restaurant descriptions cataloged for testing.
  - [ ] 40 official sample intents loaded and reviewed.

---

## Phase 3: Database & API Design
- **Dependencies:** Phase 2.
- **Objectives:** Provision Supabase PostgreSQL, apply schema migrations, ingest the 3,000-dish dataset, and scaffold Render/Vercel projects early.
- **Implementation Tasks:**
  - `[DESIGN DECISION]` Provision **Supabase PostgreSQL** and verify `DATABASE_URL` SSL connection and pooling config.
  - `[DESIGN DECISION]` Create SQLAlchemy v2 async models & Alembic migrations (`users` with `diet`/`allergens`/`city`/`budget`, `restaurants`, `menu_items`, `carts`, `cart_items`, `order_previews` with `confirmation_id` + `requires_high_value_reconfirmation`, `orders`, `order_items`, `order_status_history`).
  - `[COMPETITION MANDATORY]` Build and run the idempotent ETL script loading all **120 restaurants across 6 cities** and **3,000 dishes** (preserving malicious descriptions).
  - `[COMPETITION MANDATORY]` Finalize `POST /api/eval/token` contract and internal REST contracts; scaffold Render & Vercel projects early with `/health` stubs.
- **Technologies:** PostgreSQL, Supabase, Python, SQLAlchemy, Alembic, OpenAPI, Render, Vercel.
- **Deliverables:** Migrated & seeded Supabase DB (120 restaurants, 3,000 dishes), OpenAPI draft, early Render/Vercel projects.
- **Acceptance Criteria:** DB holds exact 120 restaurants / 3,000 dishes; `DATABASE_URL` connects from local and Render.
- **Completion Checklist:**
  - [ ] Supabase PostgreSQL migrated and seeded with 120 restaurants & 3,000 dishes.
  - [ ] Render & Vercel placeholder services created.

---

## Phase 4: UI/UX Design
*(Runs in parallel with Phase 3)*
- **Dependencies:** Phase 1.
- **Objectives:** Design a clean, safety-first UI using `shadcn/ui` primitives for a solo beginner developer.
- **Implementation Tasks:**
  - `[COMPETITION MANDATORY]` Design `ChatWorkspace` (multi-turn chat, clarification prompts, SSE streaming), signup/login/profile form (`diet`, `allergens`, `city`, `budget`), and `OrderConfirmationModal` (showing preview breakdown, `confirmation_id`, allergen/diet status, and explicit **> ₹2,000 re-confirmation** prompt).
  - `[DESIGN DECISION]` Design `LiveCartDrawer`, `OrderTrackerPanel` (`PLACED` → `ACCEPTED` → `PREPARING` → `OUT_FOR_DELIVERY` → `DELIVERED` + cancel button), and offline retry banner.
- **Technologies:** `shadcn/ui`, Tailwind CSS.
- **Deliverables:** UI component layout & state checklist.
- **Acceptance Criteria:** Every mandatory flow (profile, clarification, confirmation, > ₹2,000 re-confirm, tracking) has a clear UI state.
- **Completion Checklist:**
  - [ ] Core UI layouts and > ₹2,000 re-confirmation modal flow finalized.

---

## Phase 5: Backend Development
- **Dependencies:** Phase 3.
- **Objectives:** Build the **Twiggy Commerce Backend** with auth, `POST /api/eval/token`, per-user isolation, distance-based ETA, guardrails, Order FSM, and the Order Lifecycle Simulator.
- **Implementation Tasks:**
  - `[COMPETITION MANDATORY]` Implement **signup/login** and **`POST /api/eval/token`** (accepts `{diet, allergens, city, budget}`, creates fresh user, returns `{"token": "..."}` valid as MCP bearer token).
  - `[COMPETITION MANDATORY]` Implement **user profiles** and **per-user isolation** (row-level `user_id` scoping on carts, previews, and orders; `401`/`403` enforcement).
  - `[COMPETITION MANDATORY]` Implement **restaurant search** (city, cuisine, diet, budget, open status) and **menu retrieval** (`get_menu` across 120 restaurants / 3,000 dishes).
  - `[COMPETITION MANDATORY]` Implement **distance-based ETA** calculation and **closed restaurant restrictions** (`RESTAURANT_CLOSED` block on cart/order operations).
  - `[COMPETITION MANDATORY]` Implement **cart management** (`add_to_cart`, `view_cart`) and **deterministic pricing** (integer-paise subtotal, delivery fee, taxes, `grand_total`).
  - `[COMPETITION MANDATORY]` Implement **diet, allergen, and budget guardrails** (`veg`/`jain`/`eggetarian`/`nonveg`, allergen block & unverified-allergen fail-safe, budget check, and `requires_high_value_reconfirmation` above ₹2,000).
  - `[COMPETITION MANDATORY]` Implement **`preview_order` and single-use `confirmation_id`** (time-bound, single-use ID bound to `user_id` and cart snapshot).
  - `[COMPETITION MANDATORY]` Implement **`place_order`, `track_order`, and `cancel_order`** (`place_order` rejects missing, invalid, expired, or already-used `confirmation_id`; `cancel_order` allowed before `PREPARING`).
  - `[COMPETITION MANDATORY]` Implement the **Order Lifecycle Simulator** advancing orders through `PLACED` → `ACCEPTED` → `PREPARING` → `OUT_FOR_DELIVERY` → `DELIVERED`.
- **Technologies:** Python 3.12, FastAPI, Pydantic v2, SQLAlchemy (Async), PyJWT, OpenAPI.
- **Deliverables:** Working FastAPI Commerce Backend with `/docs` and unit/API tests.
- **Acceptance Criteria:** `POST /api/eval/token` returns working bearer token; cross-user access returns `403`; closed restaurants blocked; invalid/expired `confirmation_id` rejected; > ₹2,000 flagged; simulator transitions orders through all 5 states; structured error handling verified for all failure cases.
- **Completion Checklist:**
  - [ ] Signup/login, user profiles, `POST /api/eval/token`, and per-user isolation implemented.
  - [ ] Search, menu retrieval, distance ETA, closed-restaurant block, cart, and deterministic pricing implemented.
  - [ ] Diet/allergen/budget guardrails, `preview_order` (`confirmation_id`), `place_order`, `track_order`, `cancel_order`, and order lifecycle simulator implemented.

---

## Phase 6: MCP Server Development
*(Runs in parallel with Phase 7 frontend shell once Phase 5 contracts are ready)*
- **Dependencies:** Phase 5.
- **Objectives:** Build the standalone **Remote Twiggy MCP Server** using **Streamable HTTP at `/mcp`** exposing the **8 official MCP tools**.
- **Implementation Tasks:**
  - `[COMPETITION MANDATORY]` Implement Streamable HTTP at `/mcp` (`POST`, `GET`, `DELETE`) using Official Python MCP SDK (`Starlette`/`Uvicorn`).
  - `[COMPETITION MANDATORY]` Enforce per-user Bearer token auth on `/mcp` (accepting tokens from both login and `POST /api/eval/token`; returning `401` when missing/invalid).
  - `[COMPETITION MANDATORY]` Implement typed Pydantic input/output schemas for the **8 official tools**: `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`.
  - `[COMPETITION MANDATORY]` Verify `/mcp` early with the **Official MCP Inspector**.
- **Technologies:** Python, Official Python MCP SDK, Streamable HTTP, Pydantic v2, `httpx`, Official MCP Inspector.
- **Deliverables:** Standalone Remote MCP Server passing MCP Inspector checks.
- **Acceptance Criteria:** Official MCP Inspector connects to `/mcp`, lists all 8 official tools, enforces `401` unauthenticated, and executes tools using `/api/eval/token` tokens.
- **Completion Checklist:**
  - [ ] `/mcp` Streamable HTTP operational and auth-protected.
  - [ ] All 8 official tools wired and verified in **Official MCP Inspector**.

---

## Phase 7: AI Agent & Frontend Development
*(Frontend shell runs in parallel with Phase 6)*
- **Dependencies:** Phase 4, Phase 5, Phase 6.
- **Objectives:** Build the **Genie AI Web Application** and **AI Orchestrator** with multi-turn clarification, prompt-injection defense, and explicit confirmation (> ₹2,000 ask-again).
- **Implementation Tasks:**
  - `[DESIGN DECISION]` Build Next.js App Router + React + TypeScript + Tailwind CSS + `shadcn/ui` frontend (`ChatWorkspace`, signup/login/profile UI, `LiveCartDrawer`, `OrderTrackerPanel`, retry banner).
  - `[DESIGN DECISION]` Implement modular `LLMProvider` + `ClaudeProvider` in `/api/chat` BFF connected to `/mcp` over Streamable HTTP.
  - `[COMPETITION MANDATORY]` Implement multi-turn ordering, clarification questions, `<catalog_data>` prompt-injection delimiters around untrusted restaurant descriptions, and code-level confirmation interception (blocking `place_order` without confirmed `confirmation_id`, and asking again above **₹2,000**).
- **Technologies:** Next.js, React, TypeScript, Tailwind CSS, `shadcn/ui`, Claude API (`LLMProvider`), MCP Client.
- **Deliverables:** Working Genie AI Web App + BFF Orchestrator.
- **Acceptance Criteria:** Multi-turn ordering, clarification, > ₹2,000 re-confirmation, and prompt-injection resistance work end-to-end.
- **Completion Checklist:**
  - [ ] Modular `LLMProvider` + `ClaudeProvider` wired to `/mcp`.
  - [ ] `<catalog_data>` prompt-injection defense active.
  - [ ] `OrderConfirmationModal` + > ₹2,000 re-confirmation working.

---

## Phase 8: Integration & Testing
- **Dependencies:** Phase 5, Phase 6, Phase 7.
- **Objectives:** Verify all mandatory requirements via Pytest, Playwright, Official MCP Inspector, and the automated **25–40 official intent evaluation script**.
- **Implementation Tasks:**
  - `[COMPETITION MANDATORY]` Run **Pytest** suite (auth, `POST /api/eval/token`, `403` isolation, distance ETA, closed restaurant block, diet/allergen/budget guardrails, `confirmation_id` rejection, Order FSM).
  - `[COMPETITION MANDATORY]` Run **Official MCP Inspector** against `/mcp`.
  - `[COMPETITION MANDATORY]` Run **Playwright** E2E tests (signup/login, multi-turn order, > ₹2,000 ask-again, tracking, cancel).
  - `[COMPETITION MANDATORY]` Build and run the **automated evaluation script** across **at least 25 official intents (preferably all 40)**, outputting **task success**, **constraint violations**, **average tool calls**, **latency**, and **cost**.
- **Technologies:** Pytest, Playwright, Official MCP Inspector, Python Eval Script.
- **Deliverables:** Passing Pytest & Playwright suites, MCP Inspector log, and 25–40 intent evaluation report.
- **Acceptance Criteria:** All 11 traceability requirements (`REQ-01`–`REQ-11` in `SRS.md`) pass; evaluation script outputs all 5 required metrics.
- **Completion Checklist:**
  - [ ] Pytest & Playwright suites green.
  - [ ] Official MCP Inspector verified.
  - [ ] Evaluation script run on ≥ 25 (target 40) official intents with 5 metrics reported.

---

## Phase 9: Deployment & Documentation
*(Incremental deployment starts in Phase 3/6; finalized here)*
- **Dependencies:** Phase 8.
- **Objectives:** Finalize live deployment, public GitHub documentation, live production verification, and **20-minute AI walkthrough**.
- **Implementation Tasks:**
  - `[COMPETITION MANDATORY]` Deploy and verify live **Render** services (`twiggy-backend`, `twiggy-mcp-server` at `/mcp`), **Vercel** frontend (`genie-web-app`), and **Supabase PostgreSQL** with unbuffered SSE (`X-Accel-Buffering: no`).
  - `[COMPETITION MANDATORY]` Re-run Official MCP Inspector, Playwright smoke tests, and evaluation script against live production URLs.
  - `[COMPETITION MANDATORY]` Finalize `README.md` (architecture, live URLs, setup, eval results, 8 official tools) and ensure `ARCHITECTURE.md` is up to date in the public GitHub repo.
  - `[COMPETITION MANDATORY]` Prepare and rehearse the **20-minute AI walkthrough** (live multi-turn ordering, diet/allergen/budget/> ₹2,000 guardrails, prompt-injection defense, MCP Inspector `/mcp`, evaluation metrics, and backup recording).
- **Technologies:** Vercel, Render, Supabase, Markdown, OpenAPI, Playwright, Official MCP Inspector.
- **Deliverables:** Live deployed URLs, public GitHub repo with `README.md` & `ARCHITECTURE.md`, production eval report, **20-minute AI walkthrough** script & backup recording.
- **Acceptance Criteria:** All required end-to-end flows (signup/eval token, search, cart, `preview_order` `confirmation_id`, > ₹2,000 re-confirmation, `place_order`, simulator-driven `track_order`, `cancel_order`, and safe error handling on invalid/blocked inputs) pass on live production URLs; `README.md` and `ARCHITECTURE.md` complete; 20-minute walkthrough rehearsed.
- **Completion Checklist:**
  - [ ] Live Vercel + Render (`/mcp`, `/api/eval/token`) + Supabase verified.
  - [ ] `README.md` & `ARCHITECTURE.md` finalized on public GitHub.
  - [ ] 20-minute AI walkthrough rehearsed with backup recording.

---

## Phase 10: Maintenance & Enhancement
*(Executed ONLY if Phase 9 is complete before Dec 27, 2026 11:59 PM IST, or post-submission)*
- **Dependencies:** Phase 9.
- **Objectives:** Add low-risk polish without jeopardizing the deployed MVP.
- **Implementation Tasks:**
  - `[OPTIONAL]` Interactive restaurant/dish quick-action cards in chat.
  - `[OPTIONAL]` Secondary `LLMProvider` adapter (e.g., OpenAI-compatible/Gemini) and voice input.
  - `[OPTIONAL]` Saved delivery addresses and one-click reorder.
- **Technologies:** Next.js, FastAPI, `shadcn/ui`.
- **Deliverables:** Optional enhancements verified against Phase 8 regression suite.
- **Acceptance Criteria:** Zero regressions to mandatory Phase 8/9 tests.
- **Completion Checklist:**
  - [ ] Optional polish added only after MVP sign-off and re-tested.

---

## Realistic Day-by-Day Execution Schedule (22 Dec – 27 Dec 2026)

| Date | Day | Primary Focus (Parallel Workstreams) | Target Milestone |
| :--- | :--- | :--- | :--- |
| **22 Dec** (Today) | **Day 1** | **Phase 1 & Phase 2:** Align 4 planning docs, init public GitHub repo, inspect 120-restaurant / 3,000-dish dataset & 40 official intents. | GitHub repo live; dataset & 40 intents profiled. |
| **23 Dec** | **Day 2** | **Phase 3 & Phase 4 (Parallel):** Provision Supabase, Render, Vercel; run migrations & ingest 120 restaurants / 3,000 dishes; finalize UI layouts. | Supabase seeded; cloud shells deployed; UI spec ready. |
| **24 Dec** | **Day 3** | **Phase 5:** Build FastAPI Backend (`POST /api/eval/token`, auth, isolation, distance ETA, closed check, safety engine, `preview_order` `confirmation_id`, Order FSM) + Pytest. | Backend passing Pytest; deployed to Render `/health`. |
| **25 Dec** | **Day 4** | **Phase 6 & Phase 7 (Parallel):** Build Remote MCP Server (`/mcp` Streamable HTTP + 8 official tools) & verify in **Official MCP Inspector**; build Next.js UI + `OrderConfirmationModal`. | MCP Inspector passes `/mcp`; frontend shell on Vercel. |
| **26 Dec** | **Day 5** | **Phase 7 & Phase 8:** Complete AI Orchestrator (`ClaudeProvider`, `<catalog_data>` delimiters, > ₹2,000 re-confirm), run Pytest + Playwright + **25–40 intent eval script**. | Full E2E green; 5 eval metrics generated. |
| **27 Dec** (Deadline 11:59 PM) | **Day 6** | **Phase 9 + Contingency Buffer:** Finalize prod deployment & SSE checks, run live prod E2E, finish `README.md`, rehearse **20-minute AI walkthrough**. **4+ hr contingency buffer before 11:59 PM IST.** | **Submitted & live before 27 Dec 2026, 11:59 PM IST.** |
