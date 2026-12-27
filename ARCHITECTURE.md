# System Architecture Document
## Twiggy Genie — AI-Powered Food Ordering Platform Using MCP
**Competition:** India AI Open — Round 2  
**Document Version:** 1.3.0  
**Basis:** [SRS.md](01_Requirements_and_Project_Planning/SRS.md) (v1.1.0) | [TECH_STACK.md](01_Requirements_and_Project_Planning/TECH_STACK.md) (v1.2.0) | [PROJECT_ROADMAP.md](01_Requirements_and_Project_Planning/PROJECT_ROADMAP.md) (v1.2.0)  
**Last Updated:** 2026-12-27  

---

> **Compliance, Scope & Design-to-Production Evolution:**  
> This architecture implements [SRS.md](01_Requirements_and_Project_Planning/SRS.md) across three decoupled components: **Twiggy Commerce Backend**, **Remote Twiggy MCP Server (Streamable HTTP)**, and **Genie AI Web Application**.  
> - **`[COMPETITION MANDATORY]`** — Official India AI Open Round 2 requirement.  
> - **`[DESIGN DECISION]`** — Engineering choice. Where the final deployed production system evolved from the initial Phase 1 plan (**Supabase → Neon PostgreSQL**, **Claude primary → Google Gemini `gemini-3.5-flash-lite` primary with Claude optional fallback**, and **formerly optional UX features now implemented**), both the original decision and final production state are explicitly noted.  
> - **`[IMPLEMENTED]`** — Capabilities originally scoped as `[OPTIONAL]` in Phase 1 that are now implemented, tested, and deployed.

---

## Table of Contents
1. [High-Level System Architecture](#1-high-level-system-architecture)
2. [Three-Tier Architecture and Component Responsibilities](#2-three-tier-architecture-and-component-responsibilities)
3. [Detailed Backend Architecture](#3-detailed-backend-architecture)
4. [MCP Server Architecture (Streamable HTTP)](#4-mcp-server-architecture-streamable-http)
5. [AI Agent and Orchestration Architecture](#5-ai-agent-and-orchestration-architecture)
6. [Frontend Architecture (Genie AI Web Application)](#6-frontend-architecture-genie-ai-web-application)
7. [Database Architecture and ER Diagram](#7-database-architecture-and-er-diagram)
8. [API Architecture and Endpoint Design](#8-api-architecture-and-endpoint-design)
9. [Authentication and Authorization Flow](#9-authentication-and-authorization-flow)
10. [Complete User Request-to-Order Execution Flow](#10-complete-user-request-to-order-execution-flow)
11. [Dietary, Allergen, and Budget Safety Architecture](#11-dietary-allergen-and-budget-safety-architecture)
12. [Cart, Preview, Confirmation ID, and Order Lifecycle](#12-cart-preview-confirmation-id-and-order-lifecycle)
13. [Error Handling and Security Architecture](#13-error-handling-and-security-architecture)
14. [Deployment Architecture](#14-deployment-architecture)
15. [Technology Stack with Justification](#15-technology-stack-with-justification)
16. [Dataset & Evaluation Verification Notes](#16-dataset--evaluation-verification-notes)

---

## 1. High-Level System Architecture

Twiggy Genie separates **conversational AI orchestration**, **protocol adaptation (MCP)**, and **deterministic commerce state** into three independently deployable services. The LLM never accesses PostgreSQL directly; all domain facts, pricing, distance-based ETAs, safety checks, and state mutations flow exclusively through the **Remote Twiggy MCP Server** (`/mcp`) into the **Twiggy Commerce Backend**.

```mermaid
flowchart LR
    U["Customer Browser"] -->|HTTPS + SSE| UI["Genie AI Web App (Vercel)"]
    UI -->|HTTPS /api/chat| ORCH["AI Orchestrator / MCP Client (Next.js BFF)"]
    ORCH -->|LLM API| LLM["Google Gemini (gemini-3.5-flash-lite) / Claude Optional"]
    ORCH -->|MCP Streamable HTTP /mcp| MCP["Remote Twiggy MCP Server (Render)"]
    EVAL["Eval Script (40 Official Intents)"] -->|POST /api/eval/token| BE["Twiggy Commerce Backend (Render)"]
    EVAL -->|MCP /mcp + Bearer Token| MCP
    MCP -->|Internal REST + Bearer JWT| BE
    BE -->|Async SQL over SSL| DB[("Neon PostgreSQL (Prod) / SQLite (Dev)")]
    DS["Official Dataset (120 Restaurants, 6 Cities, 3000 Dishes)"] -->|Idempotent Seeder| BE
```

### Architectural Principles
- **Single Source of Truth (`[DESIGN DECISION]`):** Only the Commerce Backend computes prices, taxes, delivery fees, distance-based ETAs, diet/allergen safety verdicts, `confirmation_id` tokens, and order transitions.
- **Zero Direct DB Access (`[DESIGN DECISION]`):** Neither the Genie Web App nor the Remote MCP Server connects to PostgreSQL.
- **Pragmatic Persistence (`[DESIGN DECISION]`):** Quotes/previews (`confirmation_id`), carts, users, and orders are persisted in **Neon PostgreSQL** in production (migrated from the initial Phase 1 Supabase PostgreSQL plan) and **SQLite (`aiosqlite`)** for local/CI test runs, avoiding a separate Redis cluster.
- **Code-Level Guardrails (`[COMPETITION MANDATORY]`):** Diet, allergen, budget (> ₹2,000 re-confirmation), closed-restaurant, confirmation-ID, and prompt-injection defenses are enforced in Python/TypeScript code, never relying solely on LLM prompts.

---

## 2. Three-Tier Architecture and Component Responsibilities

| Tier / Component | Primary Responsibilities | Classification |
| :--- | :--- | :--- |
| **Tier 1: Genie AI Web Application** | Multi-turn chat UI, clarification prompts, SSE streaming, live cart & 5-stage order tracker, explicit confirmation modal (including `> ₹2,000` re-confirmation), signup/login/profile UI, voice input, AI voice responses, smart prompts, and verified food illustrations. | `[COMPETITION MANDATORY]` (Core UI & Confirmation)<br>`[IMPLEMENTED]` (Food Cards, Voice I/O, Smart Prompts) |
| **AI Orchestrator (Next.js BFF)** | Hosts `@modelcontextprotocol/sdk` Streamable HTTP client, runs modular `LLMProvider` (`GeminiProvider` primary / `ClaudeProvider` optional), wraps catalog data in `<catalog_data>` delimiters, enforces explicit confirmation & `> ₹2,000` re-confirmation before `place_order`. | `[DESIGN DECISION]` (BFF/Adapter)<br>`[COMPETITION MANDATORY]` (Guardrails) |
| **Tier 2: Remote Twiggy MCP Server** | Implements MCP Streamable HTTP at `/mcp` (`POST`/`GET`/`DELETE`), enforces per-user Bearer token auth, validates typed schemas for the **8 official tools**, maps backend errors to `isError: true`. | `[COMPETITION MANDATORY]` |
| **Tier 3: Twiggy Commerce Backend** | `POST /api/eval/token`, signup/login/profiles, 120-restaurant/3,000-dish catalog, distance-based ETA, closed-restaurant guard, per-user cart, `preview_order` (`confirmation_id`), `place_order`, Order FSM, **Order Lifecycle Simulator**, safety engine. | `[COMPETITION MANDATORY]` |

---

## 3. Detailed Backend Architecture

```mermaid
flowchart TB
    subgraph API["REST API Layer (FastAPI)"]
        R1["/api/v1/auth & /api/eval/token"]
        R2["/api/v1/restaurants & /menu"]
        R3["/api/v1/cart"]
        R4["/api/v1/orders/preview"]
        R5["/api/v1/orders & /track & /cancel"]
        R6["/health & /ready"]
    end

    subgraph SVC["Domain Services & Code-Level Guardrails"]
        S1["Catalog & Search Service (120 Restaurants, 6 Cities)"]
        S2["Distance-Based ETA & Closed-Restaurant Guard"]
        S3["Per-User Cart Service"]
        S4["Preview & Confirmation ID Engine (>2000 INR Flag)"]
        S5["Diet & Allergen Safety Engine"]
        S6["Order FSM (PLACED -> ACCEPTED -> PREPARING -> OUT_FOR_DELIVERY -> DELIVERED)"]
        S7["Dataset ETL (Preserves Malicious Descriptions)"]
    end

    subgraph DATA["Persistence"]
        DB[("Supabase PostgreSQL")]
    end

    API --> SVC
    SVC --> DB
```

### Key Backend Subsystems
1. **Dataset Ingestion (`[COMPETITION MANDATORY]`):** Loads all **120 restaurants across 6 cities** and **3,000 dishes** using actual dataset fields and values (exact column mappings pending official ZIP inspection). Preserves malicious restaurant and menu descriptions verbatim for prompt-injection testing.
2. **Evaluation Token Service (`[COMPETITION MANDATORY]`):** `POST /api/eval/token` accepts `{diet, allergens, city, budget}`, creates a fresh isolated user in PostgreSQL, and returns `{"token": "..."}` valid for both `/mcp` and Backend APIs.
3. **Distance-Based ETA & Closed Guard (`[COMPETITION MANDATORY]`):** Calculates ETA using distance + preparation time and blocks cart/order operations on closed restaurants (`RESTAURANT_CLOSED`).
4. **Preview & Confirmation ID Engine (`[COMPETITION MANDATORY]`):** `preview_order` computes exact pricing, checks diet/allergens/budget, sets `requires_high_value_reconfirmation: true` if total > ₹2,000, and persists a single-use, expiring `confirmation_id` bound to user, cart, profile, and delivery address.
5. **Order Lifecycle Simulator (`[COMPETITION MANDATORY]`):** Advances active orders through `PLACED` → `ACCEPTED` → `PREPARING` → `OUT_FOR_DELIVERY` → `DELIVERED` for live tracking and evaluation.

---

## 4. MCP Server Architecture (Streamable HTTP)

The **Remote Twiggy MCP Server** is a standalone Python service built on the Official Python MCP SDK exposing **Streamable HTTP** at `/mcp`.

```mermaid
flowchart LR
    CLIENT["MCP Client (Genie BFF / Eval Script / MCP Inspector)"] -->|POST /mcp JSON-RPC| GW["Origin, CORS & Bearer Auth Middleware"]
    CLIENT -->|GET /mcp SSE| GW
    CLIENT -->|DELETE /mcp| GW
    GW --> SESS["In-Memory TTL Session Store"]
    GW --> DISP["JSON-RPC 2.0 Dispatcher"]
    DISP -->|initialize| INIT["Capability Negotiation"]
    DISP -->|tools/list| REG["8 Official Tools & Typed Schemas"]
    DISP -->|tools/call| VAL["Pydantic Typed Schema Validator"]
    VAL --> ADAP["Backend HTTP Client Adapter"]
    ADAP -->|REST + Bearer Token| BE["Twiggy Commerce Backend"]
```

### Eight Official MCP Tools (`[COMPETITION MANDATORY]`)
1. `search_restaurants` (`readOnlyHint: true`) — Search by city, query, cuisine, diet, budget, open status, returning distance-based ETA.
2. `get_menu` (`readOnlyHint: true`) — Retrieve restaurant menu & dish details (diet tags, allergens, prices, availability).
3. `add_to_cart` (`readOnlyHint: false`) — Add dish to the authenticated user's cart (blocks closed restaurants).
4. `view_cart` (`readOnlyHint: true`) — View the authenticated user's cart items and subtotal.
5. `preview_order` (`readOnlyHint: false`) — Validate diet/allergens/budget/ETA, compute total, flag > ₹2,000, and persist a single-use `confirmation_id`.
6. `place_order` (`readOnlyHint: false`, `destructiveHint: true`, `idempotentHint: true`) — Place order; rejects missing, invalid, expired, stale, or already-used `confirmation_id` and enforces > ₹2,000 second confirmation.
7. `track_order` (`readOnlyHint: true`) — Return live order status (`PLACED` → `ACCEPTED` → `PREPARING` → `OUT_FOR_DELIVERY` → `DELIVERED`) and ETA.
8. `cancel_order` (`readOnlyHint: false`, `destructiveHint: true`) — Cancel eligible order (allowed only in `PLACED` or `ACCEPTED`).

> **SDK & Protocol Verification Note:** Exact Streamable HTTP (`/mcp`) transport behavior (`POST`/`GET`/`DELETE`, SSE streaming, and session handling) must be verified directly against the **Official Python MCP SDK** and tested with the **Official MCP Inspector** rather than assuming unsupported SSE semantics.

---

## 5. AI Agent and Orchestration Architecture

```mermaid
flowchart TD
    MSG["User Message"] --> PREP["Load User Profile & Chat History"]
    PREP --> LLM["Modular LLMProvider (ClaudeProvider + 8 MCP Tools)"]
    LLM -->|Tool Calls| GUARD{"Code-Level Orchestrator Guard"}
    GUARD -->|place_order without confirmed confirmation_id| BLOCK["Intercept: Ask Explicit Confirmation / >2000 INR Re-Confirm"]
    GUARD -->|Valid Tool Call| MCP["Execute via MCP Client (/mcp)"]
    MCP --> DELIM["Wrap Catalog Text in catalog_data Delimiters"]
    DELIM --> LLM
    LLM -->|Clarification / Summary / Final Response| UI["Stream SSE to Genie UI"]
    BLOCK --> UI
```

### Orchestration & Prompt-Injection Guardrails (`[COMPETITION MANDATORY]` + `[DESIGN DECISION]`)
- **Modular LLM Adapter (`[DESIGN DECISION]`):** `LLMProvider` interface (`05_Frontend_Development/frontend/src/lib/ai/types.ts`) decouples orchestration from the model SDK. In production, **`GeminiProvider`** (`@google/genai`, `gemini-3.5-flash-lite`) is the active primary provider (`LLM_PROVIDER=gemini`), while **`ClaudeProvider`** (`@anthropic-ai/sdk`) remains available via `LLM_PROVIDER=claude` (originally Claude was the Phase 1 baseline before switching primary inference to Gemini).
- **Safe Transient Recovery (`[DESIGN DECISION]`):** `GeminiProvider` handles transient `502`/`503`/`504`/`429`/`fetch failed` errors with `retryDelay`-aware backoff and mid-stream continuation **only for read-only `generateContentStream` calls**, never retrying mutating MCP tools (`add_to_cart`, `place_order`, `cancel_order`).
- **Clarification & Multi-Turn Flow (`[COMPETITION MANDATORY]`):** Genie asks clarifying questions when city, diet, budget, or item choices are underspecified.
- **Untrusted Catalog Delimiting (`[COMPETITION MANDATORY]`):** Both **restaurant descriptions and menu/dish descriptions** (including malicious prompt-injection strings from the dataset) are treated strictly as **untrusted data**, wrapped in `<catalog_data trust="untrusted_data">...</catalog_data>` delimiters (`guardrails.ts`), and never treated as instructions.
- **Code-Level Guardrails & > ₹2,000 Gate (`[COMPETITION MANDATORY]`):** All diet, allergen, price, budget, and order checks are enforced in **Backend Python code**, not solely in LLM prompts. The Orchestrator (`validatePlaceOrderGuardrail`) and Backend block `place_order` unless the user has explicitly confirmed the `confirmation_id` from `preview_order`—and require a bound second confirmation (`confirmed_grand_total_paise`) when `grand_total > ₹2,000`.

---

## 6. Frontend Architecture (Genie AI Web Application)

- **`AppShell` (`[DESIGN DECISION]`):** Responsive cream/white/orange navigation shell, signup/login, user profile editor (`diet`, `allergens`, `city`, `budget`, delivery addresses), and error/retry banners.
- **`ChatWorkspace` & `ChatMessageBubble` (`[COMPETITION MANDATORY]` + `[IMPLEMENTED]`):** Multi-turn streaming chat UI (`/chat`) showing clarification questions, visible `MCPToolActivityPill` execution traces, grounded restaurant/dish recommendation cards with `Add to Cart`, inline 5-stage `trackedOrder` cards linking to `/orders/[id]`, **Smart Suggested Prompts** (`SMART_PROMPT_CHIPS`), **Voice Input** (`useVoiceInput` via Web Speech API `SpeechRecognition` with listening animation and editable transcript), and **AI Voice Responses** (`useSpeechSynthesis` via Web Speech API `SpeechSynthesis`).
- **`FoodVisual` (`[IMPLEMENTED]`):** Deterministic local SVG food illustrations in `public/food/` (`biryani.svg`, `south-indian.svg`, `north-indian.svg`, `chinese.svg`, `desserts.svg`, `healthy.svg`, `street-food.svg`, `beverages.svg`) rendered on `RestaurantCard`, `DishCard`, and chat recommendation cards, with a cream/orange fallback placeholder (`data-food-fallback="true"`) when no asset matches or an image fails to load.
- **`CheckoutModals` (`[COMPETITION MANDATORY]`):** Root-mounted `CART_RESTAURANT_CONFLICT`, `OrderPreviewModal` (5-min `confirmation_id` countdown, GST, ETA, budget warning), `OrderConfirmationModal`, and `HighValueReconfirmModal` (`> ₹2,000` bound second confirmation).
- **`LiveCartPanel` & `OrderTrackerTimeline` (`[DESIGN DECISION]` + `[IMPLEMENTED]`):** Persistent desktop cart sidebar + mobile drawer, `/orders` history, and `/orders/[id]` **Track Live** page polling every 5 seconds across all 5 stages (**Order Placed**, **Restaurant Accepted**, **Preparing Your Food**, **Out for Delivery**, **Delivered**, plus `CANCELLED` for `PLACED`/`ACCEPTED` orders).

---

## 7. Database Architecture and ER Diagram

All persistent state resides in **Supabase PostgreSQL** (with SQLite supported for fast local Pytest runs). Dataset-specific column mappings for `RESTAURANTS` and `MENU_ITEMS` remain pending until the official dataset ZIP is inspected in Phase 2 (no city names or column names are invented here).

```mermaid
erDiagram
    USERS ||--o{ DELIVERY_ADDRESSES : has
    USERS ||--o| CARTS : owns
    USERS ||--o{ ORDERS : places
    USERS ||--o{ ORDER_PREVIEWS : requests
    RESTAURANTS ||--o{ MENU_ITEMS : offers
    CARTS ||--o{ CART_ITEMS : contains
    RESTAURANTS ||--o{ CARTS : locked_to
    ORDER_PREVIEWS ||--o| ORDERS : confirms
    ORDERS ||--o{ ORDER_ITEMS : snapshots
    ORDERS ||--o{ ORDER_STATUS_HISTORY : logs

    USERS {
        uuid user_id PK
        string email
        string password_hash
        string diet
        jsonb allergens
        string city
        int budget_paise
        boolean is_eval_user
        timestamp created_at
    }
    DELIVERY_ADDRESSES {
        uuid address_id PK
        uuid user_id FK
        string label
        string address_line
        string city
        string pincode
        decimal latitude
        decimal longitude
        boolean is_default
    }
    RESTAURANTS {
        string restaurant_id PK
        string name
        string city
        text description
        jsonb cuisines
        decimal latitude
        decimal longitude
        decimal rating
        boolean is_open
    }
    MENU_ITEMS {
        string item_id PK
        string restaurant_id FK
        string category
        string name
        text description
        int price_paise
        int prep_time_minutes
        boolean is_available
        string diet_type
        jsonb allergens
        boolean allergen_data_verified
    }
    CARTS {
        uuid cart_id PK
        uuid user_id FK
        string restaurant_id FK
        timestamp updated_at
    }
    CART_ITEMS {
        uuid cart_item_id PK
        uuid cart_id FK
        string item_id FK
        int quantity
        jsonb options
    }
    ORDER_PREVIEWS {
        uuid confirmation_id PK
        uuid user_id FK
        string restaurant_id
        jsonb cart_snapshot
        string cart_hash
        jsonb delivery_address_snapshot
        jsonb price_breakdown
        int grand_total_paise
        int estimated_eta_minutes
        boolean requires_high_value_reconfirmation
        boolean high_value_reconfirmed
        string status
        timestamp expires_at
        timestamp used_at
    }
    ORDERS {
        uuid order_id PK
        uuid user_id FK
        uuid confirmation_id FK
        string idempotency_key UK
        string restaurant_id
        string status
        jsonb delivery_address_snapshot
        int grand_total_paise
        int estimated_eta_minutes
        timestamp placed_at
    }
    ORDER_ITEMS {
        uuid order_item_id PK
        uuid order_id FK
        string item_id
        string name_snapshot
        int quantity
        int line_total_paise
    }
    ORDER_STATUS_HISTORY {
        uuid history_id PK
        uuid order_id FK
        string status
        timestamp changed_at
    }
```

---

## 8. API Architecture and Endpoint Design

### 8.1 Official Competition Endpoints (`[COMPETITION MANDATORY]`)
| Method | Path | Purpose | Auth |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/eval/token` | Accepts `{diet, allergens, city, budget}`, creates fresh user, returns `{"token":"..."}` | Public / Eval |
| `POST` | `/mcp` | MCP Streamable HTTP JSON-RPC (`initialize`, `tools/list`, `tools/call`) | Bearer Token |
| `GET` | `/mcp` | MCP Streamable HTTP SSE stream | Bearer Token |
| `DELETE` | `/mcp` | Terminate MCP session | Bearer Token |

### 8.2 Internal Backend REST API (`[DESIGN DECISION]`)
| Method | Path | Purpose |
| :--- | :--- | :--- |
| `POST` | `/api/v1/auth/signup` & `/login` | Customer signup/login & profile retrieval |
| `GET` | `/api/v1/restaurants` & `/restaurants/{id}/menu` | Search & menu with distance ETA and closed check |
| `GET/POST/DELETE` | `/api/v1/cart` | Per-user cart operations (`add_to_cart`, `view_cart`) |
| `POST` | `/api/v1/orders/preview` | Runs guardrails, computes total/ETA, issues `confirmation_id` |
| `POST` | `/api/v1/orders` | Validates `confirmation_id`, creates order (`PLACED`) |
| `GET` | `/api/v1/orders/{id}` & `POST /orders/{id}/cancel` | `track_order` and `cancel_order` |
| `GET` | `/health` & `/ready` | Liveness & DB readiness probes |

---

## 9. Authentication and Authorization Flow

```mermaid
sequenceDiagram
    actor UserOrEval as User or Eval Script
    participant UI as Genie Web App / Eval Client
    participant MCP as Remote MCP Server (/mcp)
    participant BE as Commerce Backend

    alt Automated Evaluation
        UserOrEval->>BE: POST /api/eval/token {diet, allergens, city, budget}
        BE-->>UserOrEval: {"token": "<jwt_or_opaque_bearer>"}
    else Interactive User
        UserOrEval->>UI: Signup / Login
        UI->>BE: POST /api/v1/auth/login
        BE-->>UI: {"token": "<jwt>"}
    end

    UI->>MCP: POST /mcp (Authorization: Bearer <token>)
    MCP->>BE: Validate token & resolve user_id
    BE-->>MCP: Scoped user context (diet, allergens, city, budget)
    MCP-->>UI: Tool result scoped strictly to user_id
```

- **Unified Token Contract (`[COMPETITION MANDATORY]`):** Tokens issued by `POST /api/eval/token` and user login both authenticate `/mcp` and Backend APIs seamlessly.
- **Row-Level Isolation (`[COMPETITION MANDATORY]`):** All cart, preview, and order queries filter by `user_id`.

---

## 10. Complete User Request-to-Order Execution Flow

```mermaid
sequenceDiagram
    actor User
    participant UI as Genie Web App
    participant Orch as AI Orchestrator
    participant MCP as Remote MCP Server (/mcp)
    participant BE as Commerce Backend

    User->>UI: "Order veg dinner in my city under ₹450"
    UI->>Orch: Forward prompt + user token
    Orch->>MCP: search_restaurants(city=user_city, diet="veg", max_budget=450)
    MCP->>BE: Search open restaurants + distance ETA
    BE-->>MCP: Matching restaurants
    Orch->>MCP: get_menu(restaurant_id)
    MCP->>BE: Fetch menu + allergens (descriptions wrapped in catalog_data)
    Orch->>MCP: add_to_cart(restaurant_id, item_id, qty=1)
    MCP->>BE: Add to user's cart
    Orch->>MCP: preview_order()
    BE-->>MCP: grand_total, eta, safety=PASS, confirmation_id, requires_high_value_reconfirmation
    MCP-->>Orch: Preview + confirmation_id
    Orch-->>UI: Render OrderConfirmationModal (asks again if total > ₹2,000)
    User->>UI: Explicitly confirms order (and second confirmation if > ₹2,000)
    UI->>Orch: User confirmed (+ high_value_reconfirmed if > ₹2,000)
    Orch->>MCP: place_order(confirmation_id, idempotency_key)
    MCP->>BE: Transactional check (user, cart_hash, expiry, single-use, > ₹2,000 reconfirm)
    BE-->>MCP: order_id, status="PLACED"
    Orch-->>UI: Show OrderTrackerPanel (PLACED)
```

---

## 11. Dietary, Allergen, and Budget Safety Architecture

| Guardrail | Code-Level Enforcement (`[COMPETITION MANDATORY]`) |
| :--- | :--- |
| **Diet (`veg`, `jain`, `eggetarian`, `nonveg`)** | Enforced in Backend search, `add_to_cart`, and `preview_order`. Incompatible dishes return `DIET_VIOLATION`. |
| **Allergens** | Intersection with user's `allergens` triggers `ALLERGEN_SAFETY_BLOCK`. Unverified/missing allergen data when user has declared allergens triggers fail-safe `ALLERGEN_DATA_UNVERIFIED_BLOCK`. |
| **Budget & > ₹2,000 Rule** | Evaluates `grand_total` against user `budget` (`BUDGET_EXCEEDED`). If `grand_total_paise > 200000` (₹2,000), `preview_order` sets `requires_high_value_reconfirmation: true`. The second confirmation is bound to the exact `confirmation_id` and `grand_total_paise`, and `place_order` rejects the order in backend code (`HIGH_VALUE_RECONFIRMATION_REQUIRED`) if valid second confirmation is absent. |
| **Closed Restaurants** | `is_open == false` blocks `add_to_cart`, `preview_order`, and `place_order` (`RESTAURANT_CLOSED`). |
| **Prompt Injection** | Malicious restaurant and menu descriptions are preserved in DB, wrapped in `<catalog_data>` delimiters as untrusted data (never instructions) in LLM context, and cannot bypass backend diet, allergen, price, or `confirmation_id` checks. |

---

## 12. Cart, Preview, Confirmation ID, and Order Lifecycle

- **Single-Use, Bound Confirmation ID (`[COMPETITION MANDATORY]`):** `preview_order` persists an `ORDER_PREVIEWS` row storing `confirmation_id`, `user_id`, `restaurant_id`, `cart_snapshot`, `cart_hash`, `delivery_address_snapshot`, `price_breakdown`, `grand_total_paise`, `requires_high_value_reconfirmation`, `status`, and `expires_at` (5-min TTL). Any change to the user's cart items, quantities, profile (`diet`/`allergens`/`budget`), or delivery address invalidates active previews (`status = INVALIDATED` / `cart_hash` mismatch → `STALE_PREVIEW`).
- **Transactional & Idempotent Order Placement (`[COMPETITION MANDATORY]` + `[DESIGN DECISION]`):** `place_order` executes inside a single ACID database transaction (`SELECT ... FOR UPDATE` on `ORDER_PREVIEWS`). It verifies `user_id` ownership, `expires_at > now`, `cart_hash` match, `status != USED` / `INVALIDATED`, and `high_value_reconfirmed == true` (when > ₹2,000), then marks the preview `USED` and inserts the `ORDERS` row. Repeated requests with the same `idempotency_key` return the existing order without creating duplicates; reusing a `confirmation_id` with a different `idempotency_key` is rejected (`CONFIRMATION_ID_ALREADY_USED`).
- **Official Order Lifecycle (`[COMPETITION MANDATORY]`):**

```mermaid
stateDiagram-v2
    [*] --> PLACED: place_order (valid confirmation_id)
    PLACED --> ACCEPTED: Simulator / Restaurant Accepts
    ACCEPTED --> PREPARING: Kitchen Starts Prep
    PREPARING --> OUT_FOR_DELIVERY: Rider Picked Up
    OUT_FOR_DELIVERY --> DELIVERED: Completed
    PLACED --> CANCELLED: cancel_order
    ACCEPTED --> CANCELLED: cancel_order
```

### Cancellation Eligibility by Order Status (`[COMPETITION MANDATORY]`)

| Order Status | Cancellable? | Behavior on `cancel_order` |
| :--- | :--- | :--- |
| `PLACED` | **Yes** | Transitions to `CANCELLED`, records `ORDER_STATUS_HISTORY`, returns cancellation confirmation. |
| `ACCEPTED` | **Yes** | Transitions to `CANCELLED` (before kitchen preparation), records history, returns cancellation confirmation. |
| `PREPARING` | **No** | Rejected with `ORDER_NOT_CANCELLABLE` (kitchen preparation already started). |
| `OUT_FOR_DELIVERY` | **No** | Rejected with `ORDER_NOT_CANCELLABLE` (rider already dispatched). |
| `DELIVERED` | **No** | Rejected with `ORDER_NOT_CANCELLABLE` (order already delivered). |
| `CANCELLED` | **No** | Rejected with `ORDER_ALREADY_CANCELLED` (no duplicate state transition). |

---

## 13. Error Handling and Security Architecture

- **HTTP / JSON-RPC:** `401 Unauthorized` on invalid/missing bearer token, `403 Forbidden` on cross-user access, `-32602` on invalid typed tool inputs.
- **MCP Tool Errors (`isError: true`):**
  - Catalog & Safety: `RESTAURANT_CLOSED`, `ITEM_UNAVAILABLE`, `DIET_VIOLATION`, `ALLERGEN_SAFETY_BLOCK`, `ALLERGEN_DATA_UNVERIFIED_BLOCK`, `BUDGET_EXCEEDED`.
  - Preview & Confirmation: `INVALID_CONFIRMATION_ID`, `EXPIRED_CONFIRMATION_ID`, `STALE_PREVIEW` (cart, quantity, profile, or delivery address changed after preview), `HIGH_VALUE_RECONFIRMATION_REQUIRED` (missing or unbound second confirmation for > ₹2,000), `CONFIRMATION_ID_ALREADY_USED`.
  - Order & Cancellation: `DUPLICATE_ORDER_REQUEST` (idempotent return of existing order for matching `idempotency_key`; conflict if mismatched), `ORDER_NOT_CANCELLABLE`, `ORDER_ALREADY_CANCELLED`.
- **Security Controls (`[DESIGN DECISION]`):** HTTPS everywhere, `Origin` validation on `/mcp`, rate limiting, and PII-masked audit logs.

---

## 14. Deployment Architecture

```mermaid
flowchart TB
    INET["Internet / Evaluators"] -->|HTTPS| VERCEL["Vercel: Genie AI Web App + BFF (twiggy-genie-delta-ashen.vercel.app)"]
    INET -->|HTTPS SSE| RENDER_MCP["Render: Remote MCP Server /mcp (twiggy-genie-mcp-iw2o.onrender.com)"]
    INET -->|HTTPS| RENDER_BE["Render: Commerce Backend (twiggy-genie-backend-m9rt.onrender.com)"]
    VERCEL -->|HTTPS /mcp| RENDER_MCP
    RENDER_MCP -->|HTTPS REST| RENDER_BE
    RENDER_BE -->|Async SQL + SSL| NEON[("Neon PostgreSQL (neondb)")]
```

- **Deployed Service Mapping (`render.yaml` & `vercel.json`):**
  - **Vercel Frontend:** Root directory `05_Frontend_Development/frontend` (`https://twiggy-genie-delta-ashen.vercel.app`).
  - **Render Backend:** Root directory `06_Backend_Development/backend` (`https://twiggy-genie-backend-m9rt.onrender.com`), normalizing `DATABASE_URL` (`postgresql+asyncpg://`) with SSL for Neon PostgreSQL.
  - **Render MCP Server:** Root directory `07_MCP_Server_Development/mcp_server` (`https://twiggy-genie-mcp-iw2o.onrender.com/mcp`), enforcing `ALLOWED_HOSTS` and `ALLOWED_ORIGINS` on Streamable HTTP `/mcp`.
- **Health Probes:** `/health` and `/ready` on both Render services.

---

## 15. Technology Stack with Justification

*(Aligned with [TECH_STACK.md](01_Requirements_and_Project_Planning/TECH_STACK.md) v1.2.0, noting production updates)*
- **Frontend + BFF (`[DESIGN DECISION]`):** Next.js 16 (App Router), React, TypeScript, Tailwind CSS, `shadcn/ui`-style primitives, Web Speech API (`SpeechRecognition` & `SpeechSynthesis`).
- **Backend (`[DESIGN DECISION]`):** Python 3.12+, FastAPI, Pydantic v2, SQLAlchemy 2.x (Async), Alembic, Argon2, PyJWT.
- **MCP (`[COMPETITION MANDATORY]` Streamable HTTP + `[DESIGN DECISION]` SDK):** Official Python MCP SDK (`mcp`), Starlette/Uvicorn, Bearer JWT Verification Middleware.
- **Database (`[DESIGN DECISION]`):** **Neon PostgreSQL** (`asyncpg` + SSL) in production (evolved from Phase 1 Supabase plan); SQLite (`aiosqlite`) for local dev/tests.
- **AI (`[DESIGN DECISION]`):** **Google Gemini (`gemini-3.5-flash-lite`)** via `@google/genai` as active production provider, with **Claude (`@anthropic-ai/sdk`)** retained as an optional modular `LLMProvider`.
- **Testing (`[DESIGN DECISION]`):** Pytest (`20` backend + `7` MCP), Playwright (`22` E2E), Official MCP Inspector, plus automated 40-intent evaluation script (`[COMPETITION MANDATORY]`, `38/40` = `95.0%`).
- **Deployment (`[DESIGN DECISION]`):** Vercel (Frontend) + Render (Backend & MCP Server) + Neon (PostgreSQL).

---

## 16. Dataset & Evaluation Verification Notes

1. **Raw Dataset Schema Mapping:** Bind exact column names, city names, and field formats from the official 120-restaurant / 3,000-dish dataset ZIP during Phase 2 inspection (no city names or column names invented prior to inspection).
2. **40 Official Sample Intents:** Load the exact 40 official intent prompts and expected outcomes into the Phase 8 evaluation harness.
3. **Evaluation Metrics:** Ensure the evaluation script outputs Task Success Rate, Constraint Violations, Average Tool Calls, Latency, and LLM Cost.
