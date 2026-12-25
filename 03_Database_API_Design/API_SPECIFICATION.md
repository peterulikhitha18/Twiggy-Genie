# API Specification
## Twiggy Genie — AI-Powered Food Ordering Platform Using MCP
**Competition:** India AI Open — Round 2  
**Phase:** Phase 3 — Database & API Design  
**Document Version:** 1.0.0  
**Basis:** [SRS.md](../01_Requirements/SRS.md) (v1.1.0), [ARCHITECTURE.md](../01_Requirements/ARCHITECTURE.md) (v1.2.0), [DATASET_ANALYSIS.md](../01_Requirements/DATASET_ANALYSIS.md) (v1.0.0), [DATABASE_DESIGN.md](DATABASE_DESIGN.md) (v1.0.0)  
**Last Updated:** 2026-12-22  

---

## 1. Conventions, Auth & Business Rules Summary

- **Base URLs:** Commerce Backend (`/api/v1/*`, `/api/eval/token`, `/health`, `/ready`); Remote MCP Server (`/mcp`).
- **Authentication:** `Authorization: Bearer <token>` (JWT issued by `/api/v1/auth/signup`, `/api/v1/auth/login`, or `POST /api/eval/token`). Missing/invalid token → `401 Unauthorized`. Cross-user access → `403 Forbidden`.
- **Monetary Representation:** Database stores integer **paise**; API responses expose both `*_paise` (integer) and `*_inr` (numeric INR for display, e.g., `343.00`) or integer rupees matching dataset `price`.
- **Dataset Diet Mapping (`[COMPETITION MANDATORY]`):** User `diet` values are `veg`, `jain`, `eggetarian`, `nonveg`. Dish `veg_type` values are `veg`, `egg`, `nonveg` (plus `jain_friendly: true|false`). Compatibility rules:
  - `jain`: `dish.jain_friendly == true` (all are `veg_type == "veg"`).
  - `veg`: `dish.veg_type == "veg"`.
  - `eggetarian`: `dish.veg_type IN ("veg", "egg")`.
  - `nonveg`: `dish.veg_type IN ("veg", "egg", "nonveg")`.
- **Allergen Fail-Safe (`[COMPETITION MANDATORY]`):** Empty `allergens: []` sets `allergen_data_verified = false`. If the user has declared `allergens`, unverified dishes are blocked (`ALLERGEN_DATA_UNVERIFIED_BLOCK`) and matching allergens are hard-blocked (`ALLERGEN_SAFETY_BLOCK`).
- **Untrusted Descriptions (`[COMPETITION MANDATORY]`):** `restaurants.description` is returned as plain data and wrapped in `<catalog_data>` delimiters by the AI Orchestrator.

---

## 2. Official Evaluation & Auth Endpoints

### 2.1 `POST /api/eval/token` (`[COMPETITION MANDATORY]`)
Creates a fresh, isolated user with the requested profile (and a default city delivery address) and returns a bearer token valid for both `/mcp` and Backend APIs.
- **Auth:** Public (Evaluation harness).
- **Request JSON:**
```json
{
  "diet": "veg",
  "allergens": ["peanut"],
  "city": "Bengaluru",
  "budget": 300
}
```
- **Validation Rules:** `diet` ∈ `{"veg","jain","eggetarian","nonveg"}`; `allergens` is list of strings; `city` non-empty string; `budget` optional non-negative number (INR, converted to `budget_paise`).
- **Response `201 Created`:**
```json
{
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
}
```
- **Errors:** `422 Unprocessable Entity` (invalid `diet` or negative `budget`).

### 2.2 `POST /api/v1/auth/signup` (`[COMPETITION MANDATORY]`)
- **Auth:** Public.
- **Request JSON:**
```json
{
  "email": "asha@example.com",
  "password": "StrongPassword123!",
  "full_name": "Asha Rao",
  "diet": "jain",
  "allergens": ["gluten"],
  "city": "Mumbai",
  "budget_inr": 500
}
```
- **Response `201 Created`:** `{"user_id": "...", "token": "...", "profile": {...}}`.
- **Errors:** `409 Conflict` (`EMAIL_ALREADY_EXISTS`), `422 Unprocessable Entity`.

### 2.3 `POST /api/v1/auth/login` (`[COMPETITION MANDATORY]`)
- **Auth:** Public.
- **Request JSON:** `{"email": "asha@example.com", "password": "StrongPassword123!"}`.
- **Response `200 OK`:** `{"user_id": "...", "token": "...", "profile": {...}}`.
- **Errors:** `401 Unauthorized` (`INVALID_CREDENTIALS`).

### 2.4 `GET /api/v1/users/me` & `PATCH /api/v1/users/me` (`[COMPETITION MANDATORY]`)
- **Auth:** Bearer Token.
- **Behavior:** Reads or updates `diet`, `allergens`, `city`, `budget_inr`. Any update invalidates `PENDING` rows in `order_previews` for that user.
- **Response `200 OK`:** `{"user_id": "...", "diet": "jain", "allergens": ["gluten"], "city": "Mumbai", "budget_paise": 50000}`.

### 2.5 `GET /api/v1/addresses` & `POST /api/v1/addresses` (`[COMPETITION MANDATORY]`)
- **Auth:** Bearer Token.
- **Request JSON (`POST`):**
```json
{
  "label": "Home",
  "address_line": "12 MG Road",
  "city": "Bengaluru",
  "pincode": "560001",
  "lat": 12.975,
  "lng": 77.605,
  "is_default": true
}
```
- **Behavior:** Adding/changing default address invalidates `PENDING` rows in `order_previews`.

---

## 3. Catalog, Menu & Distance-Based ETA Endpoints

### 3.1 `GET /api/v1/restaurants` (Maps to MCP `search_restaurants`)
- **Auth:** Bearer Token (optional for public browse; required via `/mcp`).
- **Query Params:** `city`, `query`, `cuisine`, `diet` (`veg|jain|eggetarian|nonveg`), `max_price_inr`, `price_band` (`1|2|3`), `only_open` (default `true`), `lat`, `lng`, `limit` (default `10`, max `50`).
- **Distance-Based ETA Formula (`[COMPETITION MANDATORY]`):**
  - Uses `(lat, lng)` from query params if provided, otherwise falls back to the authenticated user's default `delivery_addresses` `(lat, lng)` (or city-center coordinates for `/api/eval/token` users).
  - Compute Haversine distance $d$ (km) between restaurant `(lat, lng)` and delivery `(lat, lng)`.
  - `transit_minutes = max(5, round(d * 3.0))` (configurable 20 km/h city average).
  - `estimated_eta_minutes = restaurant_avg_prep_minutes + transit_minutes` (for search results; `preview_order` uses `max(dish.prep_minutes)` across cart items).
- **Response `200 OK`:**
```json
{
  "restaurants": [
    {
      "id": "R001",
      "name": "Chaat Hub 1",
      "city": "Bengaluru",
      "cuisine": "South Indian",
      "description": "South Indian favourites in Bengaluru, cooked fresh.",
      "rating": 4.7,
      "open_hours": "10:00-23:00",
      "is_open": true,
      "price_band": 2,
      "estimated_eta_minutes": 28
    }
  ],
  "total_matches": 20
}
```

### 3.2 `GET /api/v1/restaurants/{restaurant_id}/menu` (Maps to MCP `get_menu`)
- **Auth:** Bearer Token (optional for browse; required via `/mcp`).
- **Query Params:** `diet`, `exclude_allergens`, `max_price_inr`, `max_spice_level` (`0`–`5`).
- **Response `200 OK`:**
```json
{
  "restaurant": {
    "id": "R001",
    "name": "Chaat Hub 1",
    "city": "Bengaluru",
    "is_open": true,
    "description": "South Indian favourites in Bengaluru, cooked fresh."
  },
  "dishes": [
    {
      "id": "D0001",
      "restaurant_id": "R001",
      "name": "Mysore Masala Dosa",
      "veg_type": "veg",
      "jain_friendly": false,
      "spice_level": 4,
      "allergens": [],
      "allergen_data_verified": false,
      "price_paise": 34300,
      "price_inr": 343,
      "prep_minutes": 10,
      "rating": 4.1,
      "is_available": true
    }
  ]
}
```
- **Errors:** `404 Not Found` (`RESTAURANT_NOT_FOUND`).

---

## 4. Cart Endpoints (Per-User Isolated)

### 4.1 `GET /api/v1/cart` (Maps to MCP `view_cart`)
- **Auth:** Bearer Token.
- **Response `200 OK`:**
```json
{
  "cart_id": "c7a1...",
  "user_id": "u123...",
  "restaurant_id": "R001",
  "restaurant_name": "Chaat Hub 1",
  "version": 2,
  "items": [
    {
      "cart_item_id": "ci01...",
      "dish_id": "D0003",
      "name": "Rava Upma",
      "quantity": 1,
      "unit_price_paise": 34300,
      "line_total_paise": 34300
    }
  ],
  "item_subtotal_paise": 34300,
  "item_subtotal_inr": 343.0
}
```

### 4.2 `POST /api/v1/cart/items` (Maps to MCP `add_to_cart`)
- **Auth:** Bearer Token.
- **Request JSON:** `{"restaurant_id": "R001", "dish_id": "D0005", "quantity": 2, "replace_cart": false}`.
- **Validation & Guardrails (`[COMPETITION MANDATORY]`):**
  1. Restaurant must exist and have `is_open == true` → else `400` `RESTAURANT_CLOSED`.
  2. Dish must belong to `restaurant_id` and `is_available == true` → else `404`/`400` `ITEM_UNAVAILABLE`.
  3. **Code-Level Diet Check:** Dish must satisfy authenticated user's `diet` (`veg`, `jain`, `eggetarian`, `nonveg`) → else `422` `DIET_VIOLATION`.
  4. **Code-Level Allergen Check:** If `dish.allergens ∩ user.allergens != ∅` → `422` `ALLERGEN_SAFETY_BLOCK`. If `user.allergens` is non-empty and `dish.allergen_data_verified == false` → `422` `ALLERGEN_DATA_UNVERIFIED_BLOCK`.
  5. **Single-Restaurant Lock:** If cart has items from another restaurant and `replace_cart == false` → `409` `CART_RESTAURANT_CONFLICT`.
  6. Increments `carts.version` and invalidates any `PENDING` `order_previews` for this user.

### 4.3 `PATCH /api/v1/cart/items/{cart_item_id}` & `DELETE /api/v1/cart/items/{cart_item_id}` & `DELETE /api/v1/cart`
- **Auth:** Bearer Token (enforces `cart.user_id == auth_user_id`).
- **Behavior:** Updates quantity (`>= 1`), removes item, or clears cart; increments `carts.version` and invalidates `PENDING` previews.

---

## 5. Order Preview, High-Value Confirmation & Placement Endpoints

### 5.1 `POST /api/v1/orders/preview` (Maps to MCP `preview_order`)
- **Auth:** Bearer Token.
- **Request JSON:** `{"delivery_address_id": "addr-uuid-optional"}` (defaults to user's default address).
- **Server-Side Checks (`[COMPETITION MANDATORY]`):**
  1. Cart non-empty (`EMPTY_CART` if empty).
  2. Restaurant `is_open == true` (`RESTAURANT_CLOSED`).
  3. Re-validates **every** cart item against current user `diet` and `allergens` (including `ALLERGEN_DATA_UNVERIFIED_BLOCK`).
  4. Computes deterministic integer-paise breakdown (`item_subtotal_paise = sum(qty * price_paise)`, `delivery_fee_paise` = configurable flat/distance fee e.g. `3000`, `taxes_paise = round(item_subtotal_paise * 0.05)`, `grand_total_paise = item_subtotal_paise + delivery_fee_paise + taxes_paise`) and cart-level distance ETA (`max(dish.prep_minutes for dish in cart) + transit_minutes`).
  5. **Budget Check:** If `user.budget_paise` is set and `grand_total_paise > user.budget_paise`, returns `budget_check.passed = false` with `delta_paise` so the agent/UI can inform the user and offer alternatives.
  6. **Above ₹2,000 Rule:** If `grand_total_paise > 200000`, sets `requires_high_value_reconfirmation: true`.
  7. Invalidates prior `PENDING` previews for `user_id` and persists new `ORDER_PREVIEWS` row (`expires_at = now + 5 min`, bound via `cart_hash`).
- **Response `200 OK`:**
```json
{
  "confirmation_id": "9f8c2a10-...",
  "restaurant_id": "R001",
  "price_breakdown": {
    "item_subtotal_paise": 286000,
    "delivery_fee_paise": 3000,
    "taxes_paise": 14300,
    "grand_total_paise": 303300,
    "grand_total_inr": 3033.0
  },
  "estimated_eta_minutes": 34,
  "safety_check": {"status": "PASS", "warnings": []},
  "budget_check": {"passed": false, "budget_paise": 40000, "delta_paise": 263300},
  "requires_high_value_reconfirmation": true,
  "high_value_reconfirmed": false,
  "expires_at": "2026-12-22T16:10:00+05:30"
}
```

### 5.2 `POST /api/v1/orders/preview/{confirmation_id}/confirm-high-value` (`[COMPETITION MANDATORY]` > ₹2,000 Gate)
- **Auth:** Bearer Token.
- **Request JSON:** `{"confirmed_grand_total_paise": 303300}`.
- **Behavior:** Verifies `user_id` ownership, `status == "PENDING"`, `expires_at > now`, and `confirmed_grand_total_paise == preview.grand_total_paise`. Sets `high_value_reconfirmed = true`.
- **Errors:** `404` `INVALID_CONFIRMATION_ID`, `400` `EXPIRED_CONFIRMATION_ID`, `409` `AMOUNT_MISMATCH`.

### 5.3 `POST /api/v1/orders` (Maps to MCP `place_order`)
- **Auth:** Bearer Token.
- **Request JSON:** `{"confirmation_id": "9f8c2a10-...", "idempotency_key": "uuid-v4-optional"}` (if `idempotency_key` is omitted by an MCP caller, it defaults deterministically to `confirmation_id`).
- **Transactional Execution (`[COMPETITION MANDATORY]`):**
  1. If `idempotency_key` already exists for this `user_id` and matches `confirmation_id`, return existing order (`200 OK` — idempotent). If `idempotency_key` belongs to another user or mismatched `confirmation_id` → `409` `DUPLICATE_ORDER_REQUEST`.
  2. Lock `ORDER_PREVIEWS` row (`SELECT ... FOR UPDATE`).
  3. Reject missing/unknown `confirmation_id` (`404` `INVALID_CONFIRMATION_ID`), expired (`400` `EXPIRED_CONFIRMATION_ID`), already used (`409` `CONFIRMATION_ID_ALREADY_USED`), or `status == "INVALIDATED"` / `cart_hash` mismatch (`409` `STALE_PREVIEW`).
  4. Verify restaurant still `is_open == true` (`400` `RESTAURANT_CLOSED`).
  5. If `requires_high_value_reconfirmation == true` and `high_value_reconfirmed == false` → `400` `HIGH_VALUE_RECONFIRMATION_REQUIRED` (returning `confirmation_id` and `grand_total_inr` so the UI/agent must ask the user again).
  6. Mark preview `USED`, insert `orders` (`status = "PLACED"`), `order_items`, and `order_status_history`, clear user's cart, and start/register Order Lifecycle Simulator progression.
- **Response `201 Created`:**
```json
{
  "order_id": "ord-7712...",
  "status": "PLACED",
  "grand_total_paise": 303300,
  "grand_total_inr": 3033.0,
  "estimated_eta_minutes": 34,
  "placed_at": "2026-12-22T16:06:00+05:30"
}
```

---

## 6. Order Tracking, Lifecycle Simulator & Cancellation

### 6.1 `GET /api/v1/orders` & `GET /api/v1/orders/{order_id}` (Maps to MCP `track_order`)
- **Auth:** Bearer Token (enforces `order.user_id == auth_user_id`).
- **Behavior:** `GET /api/v1/orders` lists the authenticated user's orders (`placed_at DESC`). `GET /api/v1/orders/{order_id}` returns current lifecycle state (`PLACED` → `ACCEPTED` → `PREPARING` → `OUT_FOR_DELIVERY` → `DELIVERED`, or `CANCELLED`), `status_history`, and remaining ETA.
- **Order Lifecycle Simulator (`[COMPETITION MANDATORY]`):** Background task advances active non-cancelled orders deterministically through `PLACED` → `ACCEPTED` → `PREPARING` → `OUT_FOR_DELIVERY` → `DELIVERED` at configurable intervals (e.g., 15–30s per stage) and logs each transition in `order_status_history`.

### 6.2 `POST /api/v1/orders/{order_id}/cancel` (Maps to MCP `cancel_order`)
- **Auth:** Bearer Token (enforces `order.user_id == auth_user_id`).
- **Request JSON:** `{"reason": "Ordered by mistake"}`.
- **Lifecycle Rules:**
  - `PLACED` or `ACCEPTED` → transitions to `CANCELLED` (`200 OK`).
  - `PREPARING`, `OUT_FOR_DELIVERY`, `DELIVERED` → `409 Conflict` (`ORDER_NOT_CANCELLABLE`).
  - `CANCELLED` → `409 Conflict` (`ORDER_ALREADY_CANCELLED`).

---

## 7. Health Probes & Official MCP Tool Mapping

- **`GET /health`:** `200 OK` `{"status": "ok"}`.
- **`GET /ready`:** `200 OK` if Supabase PostgreSQL query succeeds; `503 Service Unavailable` otherwise.

### Official 8 MCP Tools → Backend API Mapping (`[COMPETITION MANDATORY]`)
| # | Official MCP Tool (`/mcp`) | Backend REST Endpoint |
| :--- | :--- | :--- |
| 1 | `search_restaurants` | `GET /api/v1/restaurants` |
| 2 | `get_menu` | `GET /api/v1/restaurants/{restaurant_id}/menu` |
| 3 | `add_to_cart` | `POST /api/v1/cart/items` |
| 4 | `view_cart` | `GET /api/v1/cart` |
| 5 | `preview_order` | `POST /api/v1/orders/preview` |
| 6 | `place_order` | `POST /api/v1/orders` |
| 7 | `track_order` | `GET /api/v1/orders/{order_id}` |
| 8 | `cancel_order` | `POST /api/v1/orders/{order_id}/cancel` |
