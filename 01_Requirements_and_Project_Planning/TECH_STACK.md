# Technology Stack Specification
## Twiggy Genie — AI-Powered Food Ordering Platform Using MCP
**Competition:** India AI Open — Round 2  
**Document Version:** 1.2.0  
**Basis:** [SRS.md](SRS.md) (v1.1.0) & [ARCHITECTURE.md](ARCHITECTURE.md) (v1.2.0)  
**Last Updated:** 2026-12-22  

---

> **Purpose & Tagging Legend:**  
> This document defines and justifies the complete technology stack for **Twiggy Genie** across its three core components: **Genie AI Web Application**, **Remote Twiggy MCP Server (Streamable HTTP)**, and **Twiggy Commerce Backend**.  
> - **`[COMPETITION MANDATORY]`** — Official India AI Open Round 2 requirement (3 components, Streamable HTTP at `/mcp`, 8 official MCP tools, `POST /api/eval/token`, dataset & evaluation script).  
> - **`[DESIGN DECISION]`** — Our engineering technology/platform choice (Next.js, FastAPI, Claude API, PostgreSQL, Supabase, Vercel, Render, Pytest, Playwright, Tailwind CSS).  
> - **`[OPTIONAL]`** — Value-add enhancement deferred until after the mandatory MVP is deployed.

---

## Table of Contents
1. [Stack Overview Matrix](#1-stack-overview-matrix)
2. [Frontend Technologies](#2-frontend-technologies)
3. [Backend Technologies](#3-backend-technologies)
4. [MCP Server Technologies](#4-mcp-server-technologies)
5. [Database & Hosting Technologies](#5-database--hosting-technologies)
6. [AI & Modular LLM Orchestration](#6-ai--modular-llm-orchestration)
7. [Testing & Evaluation Technologies](#7-testing--evaluation-technologies)
8. [Deployment & Hosting Platforms](#8-deployment--hosting-platforms)
9. [Documentation Technologies](#9-documentation-technologies)
10. [Competition Compatibility & Verification Checklist](#10-competition-compatibility--verification-checklist)

---

## 1. Stack Overview Matrix

| Layer | Technologies | Primary Component(s) | Classification |
| :--- | :--- | :--- | :--- |
| **Frontend** | Next.js, React, TypeScript, Tailwind CSS, shadcn/ui | Genie AI Web Application | `[DESIGN DECISION]` (Core UI)<br>`[OPTIONAL]` (Rich Cards/Polish) |
| **Backend** | Python, FastAPI, Pydantic, SQLAlchemy | Twiggy Commerce Backend | `[DESIGN DECISION]` |
| **MCP** | Official Python MCP SDK, Streamable HTTP (`/mcp`), Auth Middleware | Remote Twiggy MCP Server | `[COMPETITION MANDATORY]` (Streamable HTTP at `/mcp`, 8 official tools, per-user auth)<br>`[DESIGN DECISION]` (Official Python MCP SDK) |
| **Database** | PostgreSQL, Supabase PostgreSQL Hosting | Twiggy Commerce Backend | `[DESIGN DECISION]` |
| **AI** | Claude API + Modular LLM Adapter Interface | Genie AI Orchestrator (BFF) | `[DESIGN DECISION]` |
| **Testing & Eval** | Pytest, Playwright, Official Intent Eval Script (25–40 intents) | All 3 Components | `[DESIGN DECISION]` (Pytest, Playwright)<br>`[COMPETITION MANDATORY]` (Eval Script & Metrics) |
| **Deployment** | Vercel (Frontend), Render (Backend & MCP Server) | Production / Evaluation Env | `[DESIGN DECISION]` |
| **Documentation** | OpenAPI, Markdown | Backend, MCP & Repo Docs | `[DESIGN DECISION]` (OpenAPI)<br>`[COMPETITION MANDATORY]` (`README.md`, `ARCHITECTURE.md`) |

---

## 2. Frontend Technologies

### 2.1 Next.js (App Router)
1. **Why We Selected It:** Unified full-stack React framework with Route Handlers (AI Orchestrator BFF), SSE streaming, and fast Vercel deployment.
2. **Component:** **Genie AI Web Application** (UI + BFF Orchestrator).
3. **Advantages:** Keeps LLM keys and MCP bearer tokens server-side; native `ReadableStream` SSE support for multi-turn chat and clarification prompts.
4. **Integration:** Browser UI talks to Next.js Route Handlers over HTTPS/SSE; Route Handlers host the MCP client connecting to `/mcp` and Claude API.

### 2.2 React
1. **Why We Selected It:** Clean component model for multi-turn chat, live cart, order lifecycle tracker, and confirmation modals.
2. **Component:** **Genie AI Web Application**.
3. **Advantages:** Stateful rendering for `ChatWorkspace`, `LiveCartDrawer`, `OrderConfirmationModal` (including > ₹2,000 re-confirmation), and `OrderTrackerPanel`.
4. **Integration:** Rendered by Next.js using TypeScript DTOs and `shadcn/ui` components.

### 2.3 TypeScript
1. **Why We Selected It:** Compile-time type safety across chat messages, the 8 official MCP tool payloads, `confirmation_id` tokens, and order states (`PLACED` → `ACCEPTED` → `PREPARING` → `OUT_FOR_DELIVERY` → `DELIVERED`).
2. **Component:** **Genie AI Web Application** (UI + BFF Orchestrator).
3. **Advantages:** Prevents runtime mismatches on critical fields like `grand_total`, `confirmation_id`, `allergens`, and `requires_high_value_reconfirmation`.
4. **Integration:** Aligned with Backend OpenAPI schemas and MCP tool schemas.

### 2.4 Tailwind CSS
1. **Why We Selected It:** Utility-first styling for rapid, responsive UI development.
2. **Component:** **Genie AI Web Application**.
3. **Advantages:** Consistent safety badge styling (`PASS`/`WARN`/`BLOCK`) and minimal production CSS bundle.
4. **Integration:** Powers `shadcn/ui` and custom chat/cart/order widgets.

### 2.5 shadcn/ui
1. **Why We Selected It:** Accessible, copy-owned UI primitives (Radix UI + Tailwind CSS) for `OrderConfirmationModal` and `LiveCartDrawer`.
2. **Component:** **Genie AI Web Application**.
3. **Advantages:** Built-in ARIA accessibility and keyboard support with zero vendor lock-in.
4. **Integration:** Renders confirmation dialogs, > ₹2,000 re-confirmation alerts, and order timelines.

---

## 3. Backend Technologies

### 3.1 Python (3.11 / 3.12+)
1. **Why We Selected It:** Ideal for async REST APIs, ingesting the 120-restaurant / 3,000-dish dataset, and running the Official Python MCP SDK.
2. **Component:** **Twiggy Commerce Backend** & **Remote Twiggy MCP Server**.
3. **Advantages:** Exact integer-paise / `Decimal` math; shared language across Backend, MCP Server, Pytest, and the 25–40 intent evaluation script.
4. **Integration:** Runs FastAPI, Official Python MCP SDK, SQLAlchemy, and Pytest.

### 3.2 FastAPI
1. **Why We Selected It:** High-performance async framework with native OpenAPI generation and clean dependency injection.
2. **Component:** **Twiggy Commerce Backend**.
3. **Advantages:** Cleanly serves `POST /api/eval/token`, signup/login, catalog/distance-ETA search, cart, `preview_order`, and order FSM endpoints; auto-generates `/docs`.
4. **Integration:** Consumed by the Remote MCP Server and evaluation harness; uses Pydantic and SQLAlchemy.

### 3.3 Pydantic (v2)
1. **Why We Selected It:** Enforces typed input/output schemas for Backend endpoints and all 8 official MCP tools.
2. **Component:** **Twiggy Commerce Backend** & **Remote Twiggy MCP Server**.
3. **Advantages:** Fails fast on invalid `diet` (`veg`, `jain`, `eggetarian`, `nonveg`), missing `confirmation_id`, or malformed tool arguments.
4. **Integration:** Bridges FastAPI, MCP tool schemas, and SQLAlchemy models.

### 3.4 SQLAlchemy (v2 Async)
1. **Why We Selected It:** Transactional async ORM for PostgreSQL.
2. **Component:** **Twiggy Commerce Backend**.
3. **Advantages:** Atomic transactions for `preview_order` `confirmation_id` single-use locking and idempotent `place_order` writes; supports SQLite for fast local Pytest runs.
4. **Integration:** Connects FastAPI services to Supabase PostgreSQL via `asyncpg`.

---

## 4. MCP Server Technologies

### 4.1 Official Python MCP SDK
1. **Why We Selected It:** Guarantees protocol-accurate MCP compliance (`initialize`, `tools/list`, `tools/call`).
2. **Component:** **Remote Twiggy MCP Server**.
3. **Advantages:** Eliminates custom JSON-RPC framing bugs; works out of the box with the Official MCP Inspector and evaluation scripts.
4. **Integration:** Registers the **8 official MCP tools** (`search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`) and delegates to FastAPI.

### 4.2 Streamable HTTP Transport (`[COMPETITION MANDATORY]`)
1. **Why We Selected It:** Officially required by the India AI Open Round 2 specification at `/mcp`.
2. **Component:** **Remote Twiggy MCP Server**.
3. **Advantages:** Single `/mcp` endpoint supporting `POST`, `GET` (SSE), and `DELETE` behind standard HTTPS proxies.
4. **Integration:** Mounted on ASGI (`Starlette`/`Uvicorn`) on Render and verified using the **Official MCP Inspector**.

### 4.3 Authentication Middleware
1. **Why We Selected It:** Enforces per-user bearer-token authentication on `/mcp` using tokens from user login or `POST /api/eval/token`.
2. **Component:** **Remote Twiggy MCP Server**.
3. **Advantages:** Rejects unauthenticated `/mcp` requests with `401`, validates `Origin` headers, and forwards scoped `user_id` context to the Backend without requiring a separate Redis cluster.
4. **Integration:** Runs as ASGI middleware in front of the Streamable HTTP MCP handler.

---

## 5. Database & Hosting Technologies

### 5.1 PostgreSQL
1. **Why We Selected It:** ACID-compliant relational storage for 120 restaurants, 3,000 dishes, per-user carts, `confirmation_id` records, and order state history.
2. **Component:** **Twiggy Commerce Backend**.
3. **Advantages:** Unique constraints on `idempotency_key` and `confirmation_id` prevent duplicate or replayed orders; `JSONB` stores allergens and cuisines cleanly.
4. **Integration:** Accessed exclusively by the Commerce Backend via SQLAlchemy.

### 5.2 Supabase PostgreSQL Hosting
1. **Why We Selected It:** Managed cloud PostgreSQL with SSL, zero-ops setup, and web inspection for the ingested dataset.
2. **Component:** **Twiggy Commerce Backend**.
3. **Advantages:** Fast provisioning for Render-hosted services.
4. **Integration:** Connected via `DATABASE_URL` over SSL; exact connection-pooling settings (direct/session pooler vs. `pgbouncer` transaction pooler) will be verified during Phase 3/5 testing.

---

## 6. AI & Modular LLM Orchestration

### 6.1 Claude API (Primary LLM)
1. **Why We Selected It:** Strong multi-turn tool calling, clarification behavior, and resilience to prompt injection when catalog data is delimited.
2. **Component:** **Genie AI Orchestrator** (Next.js BFF).
3. **Advantages:** Maps cleanly to the 8 official MCP tools and streams responses via SSE.
4. **Integration:** Called via `ClaudeProvider` inside Next.js `/api/chat`.

### 6.2 Modular LLM Adapter Layer (`[DESIGN DECISION]`)
1. **Why We Selected It:** Allows swapping to another compatible LLM provider without modifying MCP tools, Backend, or UI.
2. **Component:** **Genie AI Orchestrator** (Next.js BFF).
3. **Advantages:** Isolates model calls behind an `LLMProvider` TypeScript interface configurable via `LLM_PROVIDER`.
4. **Integration:** Translates MCP tool schemas for the active model provider.

---

## 7. Testing & Evaluation Technologies

### 7.1 Pytest
1. **Why We Selected It:** Standard async Python test runner (`pytest-asyncio`) for unit, API, safety-guardrail, user-isolation, and MCP contract tests.
2. **Component:** **Twiggy Commerce Backend** & **Remote Twiggy MCP Server**.
3. **Advantages:** Verifies `POST /api/eval/token`, closed-restaurant blocks, `preview_order` `confirmation_id` expiry, > ₹2,000 flag, and order FSM transitions.
4. **Integration:** Runs in local dev and CI.

### 7.2 Playwright
1. **Why We Selected It:** End-to-end browser testing for multi-turn chat, `OrderConfirmationModal`, > ₹2,000 re-confirmation, and order tracking.
2. **Component:** **Genie AI Web Application**.
3. **Advantages:** Validates the real user confirmation flow in a live browser.
4. **Integration:** Runs against the deployed or local Next.js app.

### 7.3 Official Intent Evaluation Script (`[COMPETITION MANDATORY]`)
1. **Why We Selected It:** Required by the competition to benchmark the system on **at least 25 (preferably all 40) official sample intents**.
2. **Component:** **QA / Evaluation Harness** (Python).
3. **Advantages:** Provisions isolated users via `POST /api/eval/token`, runs intents end-to-end, and reports **task success**, **constraint violations**, **average tool calls**, **latency**, and **cost**.
4. **Integration:** Calls `POST /api/eval/token`, `/mcp`, and/or `/api/chat` against the live system.

---

## 8. Deployment & Hosting Platforms

### 8.1 Vercel (Frontend + AI Orchestrator)
1. **Why We Selected It:** Native Next.js hosting with automatic HTTPS and fast Git deploys.
2. **Component:** **Genie AI Web Application**.
3. **Advantages:** Zero-ops CDN + serverless BFF hosting.
4. **Integration:** Connects over HTTPS to Render (`/mcp` and Backend).

### 8.2 Render (Backend & Remote MCP Server)
1. **Why We Selected It:** Simple PaaS supporting long-lived Python/Uvicorn services, HTTPS, and Streamable HTTP SSE.
2. **Component:** **Twiggy Commerce Backend** & **Remote Twiggy MCP Server**.
3. **Advantages:** Hosts `twiggy-backend` and `twiggy-mcp-server` independently with `/health` checks.
4. **Integration:** Connects to Supabase PostgreSQL and serves `/mcp` to Vercel and evaluation scripts.

---

## 9. Documentation Technologies

### 9.1 OpenAPI (3.1)
1. **Why We Selected It:** Auto-generated REST contract from FastAPI (`/docs`, `/openapi.json`).
2. **Component:** **Twiggy Commerce Backend**.
3. **Advantages:** Keeps Backend and MCP adapter schemas synchronized.
4. **Integration:** Exported to the GitHub repository.

### 9.2 Markdown
1. **Why We Selected It:** Required for `README.md` and `ARCHITECTURE.md` (`[COMPETITION MANDATORY]`), plus planning docs (`SRS.md`, `TECH_STACK.md`, `PROJECT_ROADMAP.md`).
2. **Component:** All repository documentation.
3. **Advantages:** Supports Mermaid diagrams and requirement traceability.
4. **Integration:** Versioned in GitHub.

---

## 10. Competition Compatibility & Verification Checklist

### 10.1 Compatibility Assessment
- **Three-Component & Streamable HTTP Requirement:** Designed to satisfy the official 3-component split and `/mcp` Streamable HTTP requirement (implementation and Official MCP Inspector verification pending).
- **Auth, Dataset & Guardrails:** Designed to satisfy `POST /api/eval/token`, 120-restaurant / 3,000-dish dataset ingestion, 8 official MCP tools, `confirmation_id` gate, > ₹2,000 re-confirmation, and Order FSM (`PLACED` → `ACCEPTED` → `PREPARING` → `OUT_FOR_DELIVERY` → `DELIVERED`); implementation and testing pending.

### 10.2 Operational Verification Items
1. **Raw Dataset Column Mapping:** Verify exact column headers of the 120-restaurant / 3,000-dish dataset file during Phase 2.
2. **Render & Vercel Streaming Timeouts:** Verify Render SSE keep-alive/cold starts and Vercel function timeouts during Phase 9.
3. **Supabase Connection Pooling:** Verify `asyncpg` pooling behavior (`statement_cache_size=0` if using `pgbouncer` port `6543`) during Phase 3.
