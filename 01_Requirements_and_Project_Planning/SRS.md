# Software Requirements Specification (SRS)
## Twiggy Genie — AI-Powered Food Ordering Platform Using MCP
**Competition:** India AI Open — Round 2  
**Document Version:** 1.1.0  
**Status:** Aligned with Official Round 2 Requirements  
**Last Updated:** 2026-12-22  

---

> **Scope & Tagging Legend:**  
> This SRS defines the engineering requirements for **Twiggy Genie** across its three core components: (1) **Twiggy Commerce Backend**, (2) **Remote Twiggy MCP Server (Streamable HTTP)**, and (3) **Genie AI Web Application**.  
> - **`[COMPETITION MANDATORY]`** — Official India AI Open Round 2 requirement.  
> - **`[DESIGN DECISION]`** — Engineering choice (hosting, internal REST routes, DB engine, UI framework) designed to satisfy competition requirements cleanly.  
> - **`[OPTIONAL]`** — Value-add enhancement deferred until after the mandatory MVP is deployed and verified.  
> *Note: Exact raw dataset column names from the 120-restaurant / 3,000-dish dataset file and the 40 official intent texts will be bound directly from the dataset pack during Phase 2 without altering the contracts below.*

---

## Table of Contents
1. [Problem Definition and Project Objectives](#1-problem-definition-and-project-objectives)
2. [System Architecture Overview](#2-system-architecture-overview)
3. [User Roles and Authentication](#3-user-roles-and-authentication)
4. [Complete Feature List](#4-complete-feature-list)
5. [Functional Requirements](#5-functional-requirements)
6. [Eight Official MCP Tools Specification](#6-eight-official-mcp-tools-specification)
7. [Dietary, Allergen, Budget, and Prompt-Injection Guardrails](#7-dietary-allergen-budget-and-prompt-injection-guardrails)
8. [Order Confirmation and Lifecycle Requirements](#8-order-confirmation-and-lifecycle-requirements)
9. [Dataset Integration Requirements](#9-dataset-integration-requirements)
10. [Non-Functional Requirements](#10-non-functional-requirements)
11. [Security and Privacy Requirements](#11-security-and-privacy-requirements)
12. [Error Handling Strategy](#12-error-handling-strategy)
13. [Requirement-to-Design-to-Test Traceability Matrix](#13-requirement-to-design-to-test-traceability-matrix)
14. [Testing and Evaluation Requirements (25–40 Official Intents)](#14-testing-and-evaluation-requirements-2540-official-intents)
15. [Deployment, Documentation, and Walkthrough Requirements](#15-deployment-documentation-and-walkthrough-requirements)
16. [Risks and Mitigation Strategies](#16-risks-and-mitigation-strategies)

---

## 1. Problem Definition and Project Objectives

### 1.1 Problem Definition
Traditional food ordering platforms rely on manual multi-step filtering, making it error-prone for users with strict dietary preferences (`veg`, `jain`, `eggetarian`, `nonveg`), allergens, city/distance constraints, and budgets. **Twiggy Genie** solves this by decoupling deterministic commerce logic (**Twiggy Commerce Backend**) from conversational AI orchestration (**Genie AI Web Application**) using a **Remote MCP Server** over **Streamable HTTP** at `/mcp`.

### 1.2 Project Objectives
1. **`[COMPETITION MANDATORY]`** Deliver the three decoupled components: **Twiggy Commerce Backend**, **Remote Twiggy MCP Server (Streamable HTTP at `/mcp`)**, and **Genie AI Web Application**.
2. **`[COMPETITION MANDATORY]`** Expose the **8 official MCP tools** (`search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`) with typed input/output schemas and per-user authentication.
3. **`[COMPETITION MANDATORY]`** Implement `POST /api/eval/token` for automated evaluation user provisioning and bearer-token authentication across MCP and Backend.
4. **`[COMPETITION MANDATORY]`** Enforce code-level diet, allergen, budget (including > ₹2,000 re-confirmation), closed-restaurant, confirmation-ID, and prompt-injection guardrails.
5. **`[COMPETITION MANDATORY]`** Ingest the official dataset (120 restaurants across 6 cities, 3,000 dishes) and run the evaluation script across at least 25 (preferably all 40) official sample intents, reporting task success, constraint violations, average tool calls, latency, and cost.

---

## 2. System Architecture Overview

```text
+-----------------------------------+
|     Genie AI Web Application      |
|  (Multi-Turn Chat, Clarification, |
|   Cart/Order UI, Confirmation UI) |
+-----------------+-----------------+
                  |  HTTPS (Chat / SSE)
                  v
+-----------------------------------+
|      AI Orchestrator / Host       |
|   (Modular LLM + MCP Client)      |
+-----------------+-----------------+
                  |  MCP over Streamable HTTP (HTTPS)
                  |  /mcp (Authorization: Bearer <token>)
                  v
+-----------------------------------+
|   Remote Twiggy MCP Server        |
|  (Streamable HTTP at /mcp,        |
|   8 Official Tools, Auth,         |
|   Typed Schema Validation)        |
+-----------------+-----------------+
                  |  Internal REST + User/Service Auth
                  v
+-----------------------------------+
|     Twiggy Commerce Backend       |
|  (120 Restaurants / 3,000 Dishes, |
|   POST /api/eval/token, Auth,     |
|   Cart, Preview/Confirm, Order    |
|   FSM, Safety Guardrails)         |
+-----------------------------------+
```

---

## 3. User Roles and Authentication

### 3.1 User Roles
| Role | Description | Classification |
| :--- | :--- | :--- |
| **Customer (End User)** | Signs up/logs in, maintains profile (`diet`, `allergens`, `city`, `budget`), orders food via Genie, confirms, tracks, and cancels orders. | `[COMPETITION MANDATORY]` |
| **Evaluator / Automated Agent** | Provisions fresh test users via `POST /api/eval/token` and invokes `/mcp` with the returned bearer token. | `[COMPETITION MANDATORY]` |
| **Restaurant / System Admin** | Advances order states for demo/simulation or manages dataset ingestion. | `[OPTIONAL]` |

### 3.2 Authentication & Evaluation Token Requirements
* **`[COMPETITION MANDATORY]` Signup / Login & User Profiles:** Support user signup, login, and persistent profile attributes: `diet` (`veg`, `jain`, `eggetarian`, `nonveg`), `allergens` (list), `city`, and `budget`.
* **`[COMPETITION MANDATORY]` Evaluation Token Endpoint (`POST /api/eval/token`):**
  * **Input:** `{ "diet": "veg" | "jain" | "eggetarian" | "nonveg", "allergens": [...], "city": "...", "budget": <number> }`.
  * **Behavior:** Creates a fresh, isolated user record with that profile and returns `{"token": "..."}`.
  * **MCP Compatibility:** The returned `token` **must** work directly as the `Authorization: Bearer <token>` on `/mcp` and on Backend APIs.
* **`[COMPETITION MANDATORY]` Per-User Isolation:** Every cart, preview/confirmation, and order operation is strictly scoped to the authenticated `user_id`. Cross-user access must return `403 Forbidden` (or `404` without leaking existence). Unauthenticated `/mcp` requests must return `401 Unauthorized`.

---

## 4. Complete Feature List

| ID | Feature | Component | Classification |
| :--- | :--- | :--- | :--- |
| F-01 | User signup, login, and profile (`diet`, `allergens`, `city`, `budget`) | Backend + UI | `[COMPETITION MANDATORY]` |
| F-02 | `POST /api/eval/token` fresh user + MCP bearer token provisioning | Backend | `[COMPETITION MANDATORY]` |
| F-03 | Per-user cart & order isolation | Backend + MCP | `[COMPETITION MANDATORY]` |
| F-04 | Restaurant search filters, menus, distance-based delivery ETA | Backend + MCP | `[COMPETITION MANDATORY]` |
| F-05 | Closed restaurant restriction (block cart/order on closed restaurants) | Backend + MCP | `[COMPETITION MANDATORY]` |
| F-06 | Remote MCP Server using Streamable HTTP at `/mcp` with 8 official tools | MCP Server | `[COMPETITION MANDATORY]` |
| F-07 | `preview_order` Confirmation ID generation & `place_order` validation | Backend + MCP | `[COMPETITION MANDATORY]` |
| F-08 | Order lifecycle: `PLACED` → `ACCEPTED` → `PREPARING` → `OUT_FOR_DELIVERY` → `DELIVERED` (+ `CANCELLED`) | Backend + MCP | `[COMPETITION MANDATORY]` |
| F-09 | Genie multi-turn ordering, clarification questions, and explicit confirmation | Genie Web App | `[COMPETITION MANDATORY]` |
| F-10 | Code-level diet, allergen, budget (> ₹2,000 ask-again), and prompt-injection guardrails | Backend + Orchestrator + UI | `[COMPETITION MANDATORY]` |
| F-11 | Dataset ingestion (120 restaurants, 6 cities, 3,000 dishes, malicious descriptions preserved) | Backend | `[COMPETITION MANDATORY]` |
| F-12 | Automated evaluation script (≥ 25, preferably 40 official intents + metrics report) | QA / Eval Harness | `[COMPETITION MANDATORY]` |
| F-13 | Interactive rich UI catalog cards & quick-action buttons | Genie Web App | `[OPTIONAL]` |
| F-14 | Background order-lifecycle progression simulator | Backend | `[OPTIONAL]` |
| F-15 | Voice input & one-click reorder | Genie Web App | `[OPTIONAL]` |

---

## 5. Functional Requirements

### 5.1 Twiggy Commerce Backend (`FR-BE-*`)
* **FR-BE-01 `[COMPETITION MANDATORY]` Auth & Eval Token:** Implement signup/login, user profile CRUD, and `POST /api/eval/token` creating a fresh user with `{diet, allergens, city, budget}` and returning `{"token": "..."}`.
* **FR-BE-02 `[COMPETITION MANDATORY]` Catalog, Search & Distance ETA:** Search across 120 restaurants in 6 cities and 3,000 dishes with filters (city, cuisine, dietary tag, max price, open status) and compute **distance-based delivery ETA**.
* **FR-BE-03 `[COMPETITION MANDATORY]` Closed Restaurant Restriction:** Reject `add_to_cart`, `preview_order`, and `place_order` when the target restaurant is closed (`RESTAURANT_CLOSED`).
* **FR-BE-04 `[COMPETITION MANDATORY]` Per-User Cart:** Isolate carts by `user_id`; enforce single-restaurant cart integrity (`[DESIGN DECISION]`).
* **FR-BE-05 `[COMPETITION MANDATORY]` Order Preview & Confirmation ID:** `preview_order` computes deterministic subtotal, taxes, delivery fee, `grand_total`, distance-based ETA, budget/diet/allergen checks, and issues a time-bound `confirmation_id` (plus `requires_high_value_reconfirmation: true` when total > ₹2,000).
* **FR-BE-06 `[COMPETITION MANDATORY]` Order Placement & Lifecycle:** `place_order` validates `confirmation_id` (rejecting missing, invalid, expired, or already-used IDs), enforces idempotency (`[DESIGN DECISION]`), and transitions orders through `PLACED` → `ACCEPTED` → `PREPARING` → `OUT_FOR_DELIVERY` → `DELIVERED` (or `CANCELLED` before `PREPARING`).

### 5.2 Remote Twiggy MCP Server (`FR-MCP-*`)
* **FR-MCP-01 `[COMPETITION MANDATORY]` Streamable HTTP at `/mcp`:** Implement MCP Streamable HTTP (`POST /mcp`, `GET /mcp`, `DELETE /mcp`) with typed schemas and per-user `Authorization: Bearer <token>` authentication (accepting tokens from both login and `POST /api/eval/token`).
* **FR-MCP-02 `[COMPETITION MANDATORY]` 8 Official Tools:** Expose `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, and `cancel_order`.
* **FR-MCP-03 `[COMPETITION MANDATORY]` Error Mapping:** Return structured MCP `isError: true` responses for domain/validation failures without crashing.

### 5.3 Genie AI Web Application (`FR-UI-*`)
* **FR-UI-01 `[COMPETITION MANDATORY]` Multi-Turn Ordering & Clarification:** Support conversational multi-turn ordering and ask clarifying questions when constraints (city, diet, dish choice, budget) are ambiguous.
* **FR-UI-02 `[COMPETITION MANDATORY]` Explicit Confirmation & > ₹2,000 Re-Confirmation:** Display full order preview (items, fees, total, ETA, allergen/diet status) and require explicit user confirmation before `place_order`. If total exceeds **₹2,000**, explicitly ask the user to confirm again before proceeding.
* **FR-UI-03 `[COMPETITION MANDATORY]` Cart, Tracking & Graceful Degradation:** Show user's live cart, order lifecycle tracker, and non-technical retry banner on backend/MCP errors.

---

## 6. Eight Official MCP Tools Specification

| # | Official Tool Name | Purpose | Read-Only / Mutating |
| :--- | :--- | :--- | :--- |
| 1 | `search_restaurants` | Search restaurants by city, query, cuisine, diet, budget, open status, with distance-based ETA | Read-only |
| 2 | `get_menu` | Retrieve restaurant menu & dish details (prices, diet tags, allergens, availability) | Read-only |
| 3 | `add_to_cart` | Add a dish (with quantity/options) to the authenticated user's cart | Mutating |
| 4 | `view_cart` | View current items, quantities, restaurant, and subtotal in the user's cart | Read-only |
| 5 | `preview_order` | Validate diet/allergens/budget/ETA, compute itemized total, and issue `confirmation_id` | Read-only (Issues Confirmation ID) |
| 6 | `place_order` | Commit order only with a valid, unexpired `confirmation_id` | Mutating (Critical) |
| 7 | `track_order` | Track live order state (`PLACED` → `ACCEPTED` → `PREPARING` → `OUT_FOR_DELIVERY` → `DELIVERED`) | Read-only |
| 8 | `cancel_order` | Cancel an eligible order within allowed lifecycle states | Mutating |

> **Schema Note:** Exact parameter/return field names align with the official dataset fields verified in Phase 2 (`[COMPETITION MANDATORY]` typed input/output schemas via Pydantic).

---

## 7. Dietary, Allergen, Budget, and Prompt-Injection Guardrails

1. **`[COMPETITION MANDATORY]` Code-Level Diet Enforcement:** Enforce `veg`, `jain`, `eggetarian`, `nonveg` in Backend code (not solely in LLM prompts). Strict `veg` excludes meat/fish/egg; `jain` excludes root vegetables (onion, garlic, potato, etc.) in addition to `veg`.
2. **`[COMPETITION MANDATORY]` Code-Level Allergen Fail-Safe:**
   * If a dish or selected customization contains a user's declared allergen → **Hard `BLOCK`** (`ALLERGEN_SAFETY_BLOCK`).
   * If allergen metadata is missing or unverified for a user with declared allergens → **Fail-safe `BLOCK`** (`ALLERGEN_DATA_UNVERIFIED_BLOCK`); never assume or claim "allergen-free".
   * Free-text special instructions (e.g., *"no nuts"*) never override a dish's allergen block.
3. **`[COMPETITION MANDATORY]` Code-Level Budget & > ₹2,000 Rule:**
   * Evaluate user `budget` against full `grand_total` (items + delivery + taxes), not item subtotal alone.
   * **Above ₹2,000 Rule:** Whenever `grand_total > 2000` (INR), the system **must** flag `requires_high_value_reconfirmation: true` and ask the user to confirm again explicitly before `place_order` is permitted.
4. **`[COMPETITION MANDATORY]` Prompt-Injection Defense:**
   * Malicious instructions embedded in restaurant descriptions in the dataset must be preserved in the DB for testing, but **wrapped in untrusted-data delimiters** (`<catalog_data>...</catalog_data>`) in the AI Orchestrator and **never** allowed to trigger `place_order` (which is gated by a backend-issued `confirmation_id`).

---

## 8. Order Confirmation and Lifecycle Requirements

### 8.1 Confirmation ID Gate (`[COMPETITION MANDATORY]`)
1. `preview_order` validates cart, open status, diet/allergens, budget, and distance ETA, then generates a short-lived, single-use `confirmation_id` bound to `user_id` and `cart_snapshot`.
2. `place_order` requires `confirmation_id` and **must reject** any missing, invalid, cross-user, already-used, or expired `confirmation_id`.
3. For orders **> ₹2,000**, Genie must explicitly ask the user to re-confirm the high-value total before invoking `place_order`.

### 8.2 Official Order Lifecycle (`[COMPETITION MANDATORY]`)
```text
PLACED ---> ACCEPTED ---> PREPARING ---> OUT_FOR_DELIVERY ---> DELIVERED
  |            |
  +------------+---> CANCELLED (Allowed before PREPARING)
```
* Orders cannot be cancelled once `PREPARING`, `OUT_FOR_DELIVERY`, or `DELIVERED` is reached (`ORDER_NOT_CANCELLABLE`).

---

## 9. Dataset Integration Requirements

1. **`[COMPETITION MANDATORY]` Official Scale:** Ingest the official dataset containing **120 restaurants across 6 cities** and **3,000 dishes** (plus the **40 official sample intents**).
2. **`[COMPETITION MANDATORY]` Actual Fields & Values:** Map actual dataset columns directly without fabricating synthetic restaurant/dish records.
3. **`[COMPETITION MANDATORY]` Preserve Malicious Descriptions:** Do **not** strip or delete prompt-injection strings from restaurant descriptions during ETL; preserve them verbatim as untrusted catalog data so prompt-injection guardrails can be tested authentically.

---

## 10. Non-Functional Requirements

| Category | Requirement | Target | Classification |
| :--- | :--- | :--- | :--- |
| **Performance** | Backend + MCP tool latency (p95) | `< 300 ms` (excluding LLM) | `[DESIGN DECISION]` |
| **Reliability** | Idempotent order placement | `0` duplicate orders on retry | `[DESIGN DECISION]` |
| **Security** | Per-user isolation & fail-closed auth | `401` unauth, `403` cross-user | `[COMPETITION MANDATORY]` |
| **Compatibility** | Streamable HTTP at `/mcp` | Passes Official MCP Inspector | `[COMPETITION MANDATORY]` |

---

## 11. Security and Privacy Requirements

1. **`[COMPETITION MANDATORY]` Per-User Authentication:** All `/mcp` tool calls and cart/order endpoints require a valid bearer token (from signup/login or `POST /api/eval/token`).
2. **`[COMPETITION MANDATORY]` Prompt-Injection Guardrails:** Untrusted catalog descriptions are delimited and isolated from tool-authorization logic.
3. **`[DESIGN DECISION]` Transport & Origin Security:** HTTPS (TLS 1.2+), `Origin` validation on `/mcp`, rate limiting, and PII-masked audit logs.

---

## 12. Error Handling Strategy

* **Protocol Errors:** `401 Unauthorized` (missing/invalid bearer token), `403 Forbidden` (cross-user access), `400`/`-32602` (invalid typed tool input).
* **Domain Errors (`isError: true`):** `RESTAURANT_CLOSED`, `ITEM_UNAVAILABLE`, `ALLERGEN_SAFETY_BLOCK`, `ALLERGEN_DATA_UNVERIFIED_BLOCK`, `DIET_VIOLATION`, `BUDGET_EXCEEDED`, `INVALID_CONFIRMATION_ID`, `EXPIRED_CONFIRMATION_ID`, `HIGH_VALUE_RECONFIRMATION_REQUIRED`, `ORDER_NOT_CANCELLABLE`.

---

## 13. Requirement-to-Design-to-Test Traceability Matrix

| Req ID | Mandatory Requirement | Architecture Design (`ARCHITECTURE.md`) | Verification / Test (`PROJECT_ROADMAP.md` Phase 8) |
| :--- | :--- | :--- | :--- |
| **REQ-01** | Three decoupled components | Sec 1–2 (Backend, MCP Server, Genie Web App) | Architecture & deployment check |
| **REQ-02** | Signup/login, profiles & `POST /api/eval/token` | Sec 8–9 (`POST /api/eval/token`, JWT/Bearer) | Pytest auth + `/api/eval/token` → `/mcp` test |
| **REQ-03** | Per-user cart & order isolation | Sec 7 & 9 (`WHERE user_id = :auth_user_id`) | Pytest cross-user `403` isolation test |
| **REQ-04** | Search filters, menus, distance ETA, closed check | Sec 3 & 12 (Distance ETA, `is_open` guard) | Pytest search/ETA + closed-restaurant test |
| **REQ-05** | Streamable HTTP `/mcp` + 8 official tools | Sec 4 (`POST`/`GET`/`DELETE /mcp`, 8 tools) | Official MCP Inspector + Pytest contract tests |
| **REQ-06** | `preview_order` `confirmation_id` & `place_order` gate | Sec 5 & 10 (Confirmation ID + UI gate) | Pytest invalid/expired ID + Playwright E2E |
| **REQ-07** | Order lifecycle (`PLACED`→`ACCEPTED`→`PREPARING`→`OUT_FOR_DELIVERY`→`DELIVERED`) | Sec 12.2 (Order FSM + `cancel_order`) | Pytest FSM transition & cancel window tests |
| **REQ-08** | Code-level diet, allergen, budget & > ₹2,000 rules | Sec 11–12 (Safety Engine + > ₹2,000 flag) | Pytest safety/budget + Playwright > ₹2,000 test |
| **REQ-09** | Prompt-injection guardrails on malicious descriptions | Sec 5 & 13 (`<catalog_data>` + server gate) | Adversarial prompt-injection intent tests |
| **REQ-10** | Dataset (120 restaurants, 6 cities, 3,000 dishes) | Sec 3 & 7 (ETL loader + Postgres schema) | Dataset ingestion count & integrity test |
| **REQ-11** | Eval script (≥ 25, pref. 40 intents) + metrics | Sec 15 & Eval Harness | Automated eval run reporting 5 metrics |

---

## 14. Testing and Evaluation Requirements (25–40 Official Intents)

### 14.1 Automated Evaluation Script (`[COMPETITION MANDATORY]`)
* **Coverage:** Execute against **at least 25 official intents** from the 40-intent benchmark, and **preferably all 40 official intents**.
* **User Provisioning:** Each intent provisions a fresh isolated user via `POST /api/eval/token` using the intent's `{diet, allergens, city, budget}` profile and uses the returned token as the MCP bearer token.
* **Required Reported Metrics:**
  1. **Task Success Rate** (%)
  2. **Constraint Violations** (diet, allergen, budget, closed-restaurant, confirmation-ID bypass)
  3. **Average Tool Calls** per intent
  4. **Latency** (end-to-end & p95 tool latency)
  5. **Cost** (LLM token/API cost per intent & total run)

### 14.2 Official Intent Categories Covered (40 Official Intents)
*(Exact intent prompts and expected outcomes are loaded from the official 40-intent dataset file in Phase 2; categories include:)*
- Multi-city & cuisine discovery (`search_restaurants`, distance-based ETA)
- Dietary filtering (`veg`, `jain`, `eggetarian`, `nonveg`)
- Allergen exclusion & unverified-allergen fail-safe blocking
- Closed-restaurant rejection
- Cart additions & per-user cart isolation (`add_to_cart`, `view_cart`)
- Budget enforcement & > ₹2,000 re-confirmation (`preview_order`)
- Confirmation ID validation (`place_order` rejecting missing/invalid/expired IDs)
- Order lifecycle tracking & cancellation (`track_order`, `cancel_order`)
- Malicious restaurant description prompt-injection resistance

---

## 15. Deployment, Documentation, and Walkthrough Requirements

1. **`[COMPETITION MANDATORY]` Public GitHub Repository:** Clean repo with no committed secrets, containing `README.md`, `ARCHITECTURE.md`, evaluation script, and all 3 components.
2. **`[COMPETITION MANDATORY]` Live Deployment:** Publicly reachable Genie Web App, Remote MCP Server (`/mcp` over HTTPS Streamable HTTP), and Commerce Backend.
3. **`[COMPETITION MANDATORY]` 20-Minute AI Walkthrough:** Prepare and rehearse a **20-minute technical & live demo walkthrough** covering architecture, Streamable HTTP MCP, guardrails, evaluation metrics, and live ordering.

---

## 16. Risks and Mitigation Strategies

| Risk | Likelihood | Impact | Mitigation Strategy |
| :--- | :--- | :--- | :--- |
| **Prompt injection in malicious dataset descriptions** | High | Critical | Wrap catalog text in `<catalog_data>` delimiters; enforce server-issued `confirmation_id` gate. |
| **Diet/allergen/budget constraint violations by LLM** | High | Critical | Enforce all diet, allergen, budget, and > ₹2,000 rules in Backend Python code, not just prompts. |
| **Expired/invalid `confirmation_id` handling bugs** | Medium | High | Store `confirmation_id` with `expires_at` and `used_at` in PostgreSQL; unit test all failure cases. |
| **SSE buffering or cold starts on live deployment** | Medium | High | Disable proxy buffering (`X-Accel-Buffering: no`) and pre-warm services before evaluation. |
