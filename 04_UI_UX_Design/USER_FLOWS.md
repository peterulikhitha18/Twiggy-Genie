# User Flows Specification
## Twiggy Genie — AI-Powered Food Ordering Platform Using MCP
**Phase:** Phase 4 — UI/UX Design (Design Specification Only — Not Yet Implemented)  
**Document Version:** 1.0.0  
**Last Updated:** 2026-12-22  

---

## 1. Registration & Login Flow

```mermaid
flowchart LR
    A["Landing Page (/)"] -->|New User| B["Sign Up (/signup)"]
    A -->|Returning User| C["Login (/login)"]
    B -->|POST /api/v1/auth/signup| D["Session Token + Profile Saved"]
    C -->|POST /api/v1/auth/login| D
    D --> E["Main Dashboard & AI Chat (/chat)"]
```

---

## 2. Preference Setup Flow
1. User opens `/profile` (or clicks the top City/Diet pill in `/chat`).
2. User selects `diet` (`veg`, `jain`, `eggetarian`, `nonveg`), toggles `allergens`, picks `city` (from the 6 supported cities), sets optional `budget_inr`, and adds/selects a default `delivery_address` (`lat`/`lng`).
3. Clicking **Save Preferences** calls `PATCH /api/v1/users/me`.
4. Backend invalidates any `PENDING` `order_previews` so outdated quotes cannot be used under the new diet/allergen/budget rules.

---

## 3. Restaurant Discovery Flow
1. User either asks Genie in `/chat` (invoking `search_restaurants`) OR opens `/restaurants`.
2. Filters apply: `city`, `diet`, `cuisine`, `price_band` (`1`–`3`), and `only_open`.
3. Each card shows **distance-based ETA** and `Open` / `Closed` status.
4. Closed restaurants (`is_open: false`) are clearly marked `Closed` and cannot accept cart additions (`RESTAURANT_CLOSED`).
5. Selecting an open restaurant loads `/restaurants/[id]` (`get_menu`) with dietary/allergen badges and `allergen_data_verified` warnings.

---

## 4. AI Ordering Flow (Multi-Turn & Safety Grounded)

```mermaid
sequenceDiagram
    actor User
    participant UI as Genie Chat UI
    participant Orch as AI Orchestrator
    participant MCP as Remote MCP (/mcp)

    User->>UI: "Something nice" (ambiguous)
    UI->>Orch: Send message
    Orch-->>UI: Clarifying question (cuisine, spice, budget?)
    User->>UI: "Spicy veg under ₹300 in 30 mins"
    Orch->>MCP: search_restaurants + get_menu
    MCP-->>Orch: Grounded dishes (descriptions in catalog_data delimiters)
    Orch-->>UI: Dish recommendation cards + Add to Cart buttons
    User->>UI: Clicks "Add to Cart" (or asks Genie to add)
    Orch->>MCP: add_to_cart(restaurant_id, dish_id, qty)
    MCP-->>Orch: Updated cart (or DIET_VIOLATION / ALLERGEN_SAFETY_BLOCK)
    Orch-->>UI: Live Cart Panel updates
```

---

## 5. Cart & Order Confirmation Flow

```mermaid
flowchart TD
    A["User clicks Preview Order / asks Genie to checkout"] --> B["MCP: preview_order"]
    B -->|Checks diet, allergens, is_open, budget, distance ETA| C["Order Preview Modal (shows confirmation_id & 5-min timer)"]
    C --> D{"Grand Total > ₹2,000?"}
    D -->|No (<= ₹2,000)| E["User clicks Confirm & Place Order"]
    D -->|Yes (> ₹2,000)| F["High-Value Second Confirmation Modal"]
    F --> G["User confirms exact amount -> confirm-high-value"]
    E --> H["MCP: place_order(confirmation_id, idempotency_key)"]
    G --> H
    H -->|Valid & Unexpired| I["Order Placed (PLACED) -> Order Tracker (/orders/id)"]
    H -->|Expired / Stale| J["STALE_PREVIEW / EXPIRED_CONFIRMATION_ID -> Refresh Preview"]
```

---

## 6. High-Value Order Flow (> ₹2,000)
1. `preview_order` returns `requires_high_value_reconfirmation: true` and `grand_total_inr` (e.g., `₹3,033.00` for 10 paneer biryanis in Intent #5).
2. UI displays the standard Order Preview first, then **must** present Screen 13 (**High-Value Order Second Confirmation**).
3. Only after the user explicitly confirms the exact amount does the UI call `POST /api/v1/orders/preview/{confirmation_id}/confirm-high-value`, binding `high_value_reconfirmed = true` to that exact `confirmation_id` and `grand_total_paise`.
4. `place_order` succeeds; if `place_order` were ever called without that second confirmation, the backend rejects it with `HIGH_VALUE_RECONFIRMATION_REQUIRED`.

---

## 7. Order Tracking & Cancellation Flow
1. After `place_order`, the user is routed to `/orders/[id]` (`track_order`).
2. The **Order Lifecycle Simulator** advances the order: `PLACED` → `ACCEPTED` → `PREPARING` → `OUT_FOR_DELIVERY` → `DELIVERED`.
3. While status is `PLACED` or `ACCEPTED`, the **Cancel Order** button is active; clicking it prompts for a reason and calls `cancel_order`, transitioning the order to `CANCELLED`.
4. Once status reaches `PREPARING` or later, **Cancel Order** is disabled with an explanatory message (`ORDER_NOT_CANCELLABLE`).
