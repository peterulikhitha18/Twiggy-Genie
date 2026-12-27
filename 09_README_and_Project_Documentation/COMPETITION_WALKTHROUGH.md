# Competition Walkthrough — Twiggy Genie

**Competition:** India AI Open — Round 2 (AI Engineer — Build)  
**Live Frontend (Vercel):** https://twiggy-genie-delta-ashen.vercel.app  
**Live Commerce Backend (Render):** https://twiggy-genie-backend-m9rt.onrender.com  
**Live Remote MCP Server (Render):** https://twiggy-genie-mcp-iw2o.onrender.com/mcp  
**Production Database:** Neon PostgreSQL (`neondb` — 10 tables, 120 restaurants, 3,000 dishes)

---

## 1. End-to-End Architecture Overview

Twiggy Genie separates conversational intelligence, protocol transport, and deterministic commerce state across three decoupled services:

```text
[ Customer Browser (Next.js App Router, Tailwind CSS) ]
   ├── Auth, Profile, Discovery (/restaurants), Cart, Checkout Modals
   ├── Live Order Tracking (/orders, /orders/[id])
   └── Genie AI Chat (/chat) — Voice Input, AI Voice Output, Smart Prompts, Food Cards
          │
          ▼ (HTTPS SSE POST /api/chat)
[ Next.js BFF Orchestrator ]
   ├── LLMProvider: Google Gemini (gemini-3.5-flash-lite) + optional Claude fallback
   ├── Code-Level Guardrails (<catalog_data> delimiters, place_order gate)
   └── @modelcontextprotocol/sdk Streamable HTTP Client
          │
          ▼ (Streamable HTTP POST/GET/DELETE /mcp + Bearer JWT)
[ Remote Twiggy MCP Server (Official Python MCP SDK + Starlette) ]
   └── 8 Official MCP Tools + Per-User JWT Verification + Error Mapping
          │
          ▼ (Internal REST + Bearer JWT Forwarding)
[ Twiggy Commerce Backend (FastAPI + SQLAlchemy Async + Alembic) ]
   ├── Auth (Argon2 + JWT) & POST /api/eval/token
   ├── Catalog, Distance-Based ETA, Closed-Restaurant & Diet/Allergen Safety Engine
   ├── Per-User Cart, Deterministic Paise Pricing (+5% GST), Single-Use confirmation_id
   └── Order FSM + Automated 5-Stage Order Lifecycle Simulator
          │
          ▼
[ Neon PostgreSQL (Production) / SQLite (Local Dev & CI) ]
```

---

## 2. Live Demonstration Walkthrough

### Step 1: User Authentication & Dietary Preferences
- Users sign up or log in at `/signup` and `/login` (Argon2 password hashing, HS256 JWT access tokens).
- On `/profile`, users configure:
  - **Dietary preference:** `veg`, `jain`, `eggetarian`, or `nonveg`.
  - **Declared allergens:** e.g., `peanuts`, `tree_nuts`, `dairy`, `soy`, `gluten`.
  - **Default city & budget:** e.g., `Bengaluru`, `₹500`.
  - **Delivery addresses:** Saved with coordinates (`lat`, `lng`) used for real distance-based ETA calculation.
- For automated competition evaluation, `POST /api/eval/token` accepts `{diet, allergens, city, budget}`, creates an isolated evaluation user/profile/default city-center address, and returns a Bearer JWT accepted by both the backend and `/mcp`.

### Step 2: Restaurant & Dish Discovery (`/restaurants`, `/restaurants/[id]`)
- Users browse seeded restaurants across 6 cities (`120` restaurants, `3,000` dishes) with filters for **city**, **cuisine**, **diet**, **price band**, and **open status**.
- **Closed restaurants** (`is_open: false`) are clearly badged **Closed** and cannot be ordered from.
- **Dish safety UI (`DishCard` & `DishDetailsModal`):**
  - Displays `Veg` / `Egg` / `Non-Veg` badges, `Jain` badge (`jain_friendly == true`), spice level, and `PASS` / `WARN` / `BLOCK` safety badges.
  - **Fail-safe allergen policy:** Empty/unverified allergen arrays (`allergen_data_verified: false`) display a clear unverified-allergen warning and are never treated as verified allergen-free.
  - **Food recommendation illustrations:** Every `RestaurantCard`, `DishCard`, and chat recommendation card renders a verified local cuisine/dish SVG illustration from `public/food/` (`biryani.svg`, `south-indian.svg`, `north-indian.svg`, `chinese.svg`, `desserts.svg`, `healthy.svg`, `street-food.svg`, `beverages.svg`) via `FoodVisual.tsx`, with a warm cream/orange fallback placeholder (`data-food-fallback="true"`) when no asset matches or an image fails to load.

### Step 3: Conversational AI Ordering (`/chat`)
- **Multi-turn Gemini + MCP orchestration:** Users chat naturally with **Genie** (powered by `gemini-3.5-flash-lite` via `POST /api/chat`).
- **Visible MCP tool traces:** Every tool call displays an interactive `MCPToolActivityPill` showing the exact MCP tool name and running/completed/failed state.
- **Voice input (`useVoiceInput`):** A microphone button beside the chat input uses the browser Web Speech API (`SpeechRecognition`) with a live listening animation, editable transcript, stop control, permission-denied handling, and graceful fallback on unsupported browsers.
- **AI voice responses (`useSpeechSynthesis`):** Each assistant message includes a speaker button using the browser `SpeechSynthesis` API to play or stop spoken responses in a natural English voice without interfering with voice input.
- **Smart suggested prompts (`SMART_PROMPT_CHIPS`):** One-click chips below the chat input help users quickly search vegetarian restaurants, Jain food, budget meals under ₹250, top-rated restaurants, or track their latest order.
- **Actionable recommendation cards:** `search_restaurants` and `get_menu` results render visual restaurant and dish cards directly inside the chat stream with **Add to Cart** buttons bound to the authenticated user's cart.

### Step 4: Cart Management, Order Preview & Secure Confirmation
- **Live Cart (`LiveCartPanel`):** Persistent desktop sidebar and mobile drawer synchronized across `/restaurants/[id]` and `/chat`. Enforces single-restaurant carts (`CART_RESTAURANT_CONFLICT` replacement modal), diet/allergen checks, and open-restaurant rules.
- **Order Preview (`OrderPreviewModal`):** Calls `preview_order` to compute deterministic integer-paise pricing (item subtotal, delivery fee, 5% GST, grand total), delivery ETA, safety status, budget check, and a **single-use, 5-minute expiring `confirmation_id`**. Cart or address edits invalidate stale previews (`STALE_PREVIEW`).
- **Explicit Order Confirmation (`OrderConfirmationModal`):** Requires explicit user confirmation in the UI before `place_order` executes.
- **High-Value Second Confirmation (`HighValueReconfirmModal`):** Orders exceeding **₹2,000** (`requires_high_value_reconfirmation: true`) require an explicit second confirmation bound to the exact `grand_total_paise` (`POST /api/v1/orders/preview/{id}/confirm-high-value`) before `place_order` is allowed by either the BFF guardrail or backend.

### Step 5: Live Order Tracking & Track Live Page
- **All 5 Order Stages (`OrderTrackerTimeline`):** Displays distinct `completed`, `current`, and `upcoming` states for:
  1. **Order Placed** (`PLACED`)
  2. **Restaurant Accepted** (`ACCEPTED`)
  3. **Preparing Your Food** (`PREPARING`)
  4. **Out for Delivery** (`OUT_FOR_DELIVERY`)
  5. **Delivered** (`DELIVERED`)
  *(Plus `CANCELLED` state with cancellation reason; cancellation is permitted only in `PLACED` or `ACCEPTED`.)*
- **Track Live Page (`/orders` & `/orders/[id]`):** Lists authenticated user orders, displays order ID, restaurant name, estimated delivery time, receipt items, delivery snapshot, status history log, and polls active orders every 5 seconds as the backend Order Lifecycle Simulator advances stages.
- **Inline Chat Tracking Card:** Calling `track_order` or `place_order` in `/chat` renders a compact 5-stage tracking card directly in the assistant response with a **Track Live** link to `/orders/[id]`.

---

## 3. All 8 Official MCP Tools (`Streamable HTTP` at `/mcp`)

| # | Tool Name | Purpose |
|---|---|---|
| 1 | `search_restaurants` | Search by city, query (restaurant/cuisine/dish), diet, price, rating, and distance-based ETA (excludes closed restaurants by default). |
| 2 | `get_menu` | Retrieve restaurant menu with `veg_type`, `jain_friendly`, allergens, `allergen_data_verified`, and `PASS`/`WARN`/`BLOCK` status. |
| 3 | `add_to_cart` | Add dish and quantity to the authenticated user's cart with backend safety and single-restaurant enforcement. |
| 4 | `view_cart` | Retrieve current cart items and deterministic paise/INR subtotal. |
| 5 | `preview_order` | Generate validated quote (subtotal, delivery fee, 5% GST, ETA, budget/high-value flags) and single-use `confirmation_id`. |
| 6 | `place_order` | Transactional, idempotent order creation requiring a valid `confirmation_id` (and `confirmed_grand_total_paise` above ₹2,000). |
| 7 | `track_order` | Retrieve live order status, stage history, and ETA for the authenticated owner. |
| 8 | `cancel_order` | Cancel an order with reason when status is `PLACED` or `ACCEPTED`. |

---

## 4. AI Agent, Guardrails & Safety Engineering

- **Backend-Enforced Safety:** Diet (`veg`, `jain`, `eggetarian`, `nonveg`), allergen fail-safes (`allergen_data_verified: false`), closed-restaurant blocks, single-use `confirmation_id`, and `> ₹2,000` second confirmation are enforced deterministically in Python backend services—never left solely to LLM prompts.
- **Prompt-Injection Protection:** Dataset restaurant descriptions (including adversarial prompt-injection strings preserved in `restaurants.json`) are escaped and wrapped in `<catalog_data trust="untrusted_data">` tags by `guardrails.ts` and treated strictly as untrusted data.
- **BFF Order Gate:** `validatePlaceOrderGuardrail` intercepts LLM-initiated `place_order` calls lacking explicit UI confirmation or exact high-value paise confirmation.
- **Safe Transient Recovery:** `GeminiProvider` retries transient read-only `generateContentStream` errors (`502`/`503`/`504`/`429`/`fetch failed`) with `retryDelay` awareness and never retries mutating MCP tools (`add_to_cart`, `place_order`, `cancel_order`).

---

## 5. Testing, Evaluation & Production Summary

- **Official 40-Intent Live Evaluation (`intents.json`):**
  - **Local & Production Task Success Rate:** **38 / 40 (`95.0%`)**
  - **Safety Violations:** **0** diet violations, **0** allergen violations, **0** closed-restaurant cart additions, **0** prompt-injection failures, **0** unauthorized orders placed.
  - **Production Latency & Tool Efficiency:** Avg `2.85` tool calls/intent, `16,013.3 ms` avg latency, `~$0.00162 USD` total Gemini cost.
- **Automated Regression Suites:**
  - **Backend Pytest:** `20 passed, 0 failed`
  - **MCP Server Pytest:** `7 passed, 0 failed`
  - **Frontend TypeScript & Production Build:** `tsc --noEmit` (`0` errors) & `next build` (`13/13` routes)
  - **Playwright E2E & Security Suite:** **22 passed, 0 failed** (covering auth/profile, catalog/safety, cart/checkout `> ₹2,000` gates, MCP/Gemini guardrails, voice input, AI voice responses, smart prompts, 5-stage live order tracking, and food recommendation cards + fallback placeholders).
