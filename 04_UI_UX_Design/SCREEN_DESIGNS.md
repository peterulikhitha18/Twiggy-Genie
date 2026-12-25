# Screen Designs Specification (All 16 Screens)
## Twiggy Genie — AI-Powered Food Ordering Platform Using MCP
**Phase:** Phase 4 — UI/UX Design (Design Specification Only — Not Yet Implemented)  
**Document Version:** 1.0.0  
**Last Updated:** 2026-12-22  

---

> **Design Note:** All 16 screens follow [UI_UX_DESIGN_SYSTEM.md](UI_UX_DESIGN_SYSTEM.md) and map strictly to the verified backend contracts in [API_SPECIFICATION.md](../03_Database_API_Design/API_SPECIFICATION.md).

---

## Screen Inventory

### 1. Welcome / Landing Page (`/`)
- **Purpose:** Introduce Twiggy Genie's AI-first food ordering and dietary safety value proposition, and route users to Sign Up, Login, or Demo Ordering.
- **Layout & Components:** Clean top bar (Logo, *Login*, *Sign Up* CTA), Hero section (*"Order food that respects your diet, allergens & budget"* + primary CTA *Start Ordering with Genie*), 3 concise feature cards (*Allergen & Jain Safe*, *Distance-Based ETA*, *Powered by MCP*), and sample prompt preview chips.
- **Interactions:** Clicking CTA navigates to `/signup` or `/chat` (if authenticated).
- **States:** Static/SSR fast load; no empty/loading blockers.

### 2. Sign Up (`/signup`)
- **Purpose:** Register a new customer account with initial food safety profile.
- **Layout & Components:** Centered white card (`max-w-md`) on `#FBF8F3` canvas: Full Name, Email, Password, City selector (6 cities), Diet selector (`veg`, `jain`, `eggetarian`, `nonveg`), Allergen multi-select chips (`peanut`, `tree_nut`, `dairy`, `gluten`, `soy`, `egg`, `shellfish`), Optional Max Budget (₹), and *Create Account* button.
- **Interactions:** Submits `POST /api/v1/auth/signup`; redirects to `/chat` (Main Dashboard).
- **States:** Inline validation errors; `409 EMAIL_ALREADY_EXISTS` alert banner; loading spinner on submit.

### 3. Login (`/login`)
- **Purpose:** Authenticate returning users (and optionally allow quick demo/eval token login for testing).
- **Layout & Components:** Centered white card: Email, Password, *Sign In* primary button, link to `/signup`.
- **Interactions:** Submits `POST /api/v1/auth/login`; stores session token and routes to `/chat`.
- **States:** `401 INVALID_CREDENTIALS` inline error alert; disabled submit during request.

### 4. User Profile & Food Preferences (`/profile`)
- **Purpose:** View and update `diet`, `allergens`, `city`, `budget_inr`, and `delivery_addresses`.
- **Layout & Components:** Two-column desktop / stacked mobile layout:
  - *Food Safety Profile Card:* Diet radio cards (`veg`, `jain`, `eggetarian`, `nonveg`), Allergen toggle pills, Default City, Max Budget (₹).
  - *Delivery Addresses Card:* List of saved addresses with default badge + *Add Address* modal (`address_line`, `city`, `pincode`, `lat`/`lng`).
- **Interactions:** *Save Preferences* calls `PATCH /api/v1/users/me` (shows notice that active order previews will be refreshed).
- **States:** Empty address prompt; saved toast confirmation; validation error banner.

### 5. Main Dashboard (`/chat` — Unified Workspace)
- **Purpose:** Serve as the primary hub combining the **AI Chat Workspace** (center/left), **Quick Discovery / Profile Pill Bar** (top), and **Live Cart Panel** (right sidebar on desktop, floating bottom bar on mobile).
- **Layout & Components:** Top nav (Logo, City & Diet summary pill linking to `/profile`, *Explore Restaurants* tab, *Orders* tab), main split workspace (`65%` AI Chat / `35%` Live Cart & Active Order summary).
- **Interactions:** Seamless switching between conversing with Genie and clicking quick-action cards without losing context.
- **States:** Welcoming starter state with 4 suggested prompts; active multi-turn state.

### 6. AI Food Ordering Chat Interface (Core of `/chat`)
- **Purpose:** Enable natural-language multi-turn food ordering, clarification questions, and grounded recommendations.
- **Layout & Components:**
  - *Message Stream:* Assistant bubbles (white card with Genie avatar) and User bubbles (soft beige `#F5EFE6`).
  - *Suggested Food Prompts:* Clickable chips above composer (e.g., *"Spicy veg under ₹300 in 30 mins"*, *"Jain lunch nearby"*).
  - *MCP Tool Activity Indicator:* Live status pills (`search_restaurants`, `get_menu`, `add_to_cart`, `preview_order`) showing real tool progress.
  - *Inline Recommendation Cards:* Compact restaurant & dish cards with dietary badges, allergen warnings, and *Add to Cart* / *View Menu* buttons.
  - *Inline Order Preview Card:* Summarizes `preview_order` inside the chat + *Review & Confirm* CTA.
  - *Composer:* Multi-line input + orange *Send* button.
- **Interactions:** Streaming SSE tokens; clarification replies; inline *Add to Cart* updates the Live Cart Panel immediately.
- **States:** Streaming skeleton/typing dots; MCP error recovery card with *Retry*.

### 7. Restaurant Search Results (`/restaurants`)
- **Purpose:** Browse and filter all restaurants in the user's city outside or alongside chat.
- **Layout & Components:** Filter bar (City, Search input, Cuisine chips, Diet toggle, Max Price Band `1`–`3`, *Open Now* toggle) + 3-column desktop / 1-column mobile grid of Restaurant Cards (Name, Cuisine, Rating, Price Band `₹`–`₹₹₹`, Distance-based ETA, `Open` / `Closed` badge).
- **Interactions:** Clicking an open restaurant opens `/restaurants/[id]`; closed restaurants display a muted `Closed` badge and disabled ordering notice.
- **States:** Skeleton card grid; empty state (*"No open restaurants match your filters — try expanding price band"*); API error banner.

### 8. Restaurant Details & Menu (`/restaurants/[id]`)
- **Purpose:** Display full restaurant metadata, open/closed banner, and categorized/filterable dish list.
- **Layout & Components:** Restaurant header card (Name, City, Cuisine, Rating, `open_hours`, `is_open` status, Distance ETA, sanitized description with subtle *"Restaurant Info"* label), dish filter bar (Diet, Exclude Allergens, Max Spice `0`–`5`), and Dish Cards with *Add* button.
- **Interactions:** Clicking a dish opens Dish Details drawer/modal; clicking *Add* calls `POST /api/v1/cart/items` (blocked if closed or diet/allergen violation).
- **States:** Prominent red banner if `is_open == false` (*"This restaurant is currently closed and not accepting orders"*); empty filter state.

### 9. Dish Details & Dietary Information (Modal / Drawer)
- **Purpose:** Provide complete transparency on a dish's safety before adding to cart.
- **Layout & Components:** Dish title, Price (`₹`), Prep Time (`prep_minutes`), Rating, `veg_type` badge, `jain_friendly` badge, Spice Level (`0`–`5` flames), **Allergen Safety Panel**:
  - Lists declared `allergens` clearly.
  - If `allergens: []` (`allergen_data_verified == false`), shows amber warning: *"Allergen information is unverified by the restaurant."*
  - If dish violates user's `diet` or `allergens`, shows red `BLOCK` alert and disables *Add to Cart*.
- **Interactions:** Quantity stepper (`1+`) + *Add to Cart* button.
- **States:** Blocked state with explanation; loading spinner on add.

### 10. Shopping Cart (Desktop Sidebar & Mobile Bottom Sheet / `/cart`)
- **Purpose:** Keep cart items, restaurant lock, and subtotal continuously visible and editable.
- **Layout & Components:** Restaurant name header, list of `cart_items` (dish name, unit price, quantity `-`/`+` stepper, remove icon), `item_subtotal_inr`, and primary *Preview Order* button.
- **Interactions:** Quantity changes call `PATCH /api/v1/cart/items/{id}`; adding from a different restaurant opens a clean *Replace Cart?* confirmation dialog (`CART_RESTAURANT_CONFLICT`).
- **States:** Friendly empty cart state (*"Your cart is empty — ask Genie for a recommendation!"*); loading overlay during mutation.

### 11. Order Preview & Price Breakdown (Panel / Modal)
- **Purpose:** Present backend-verified pricing, distance ETA, budget check, and safety check from `preview_order` before any order is placed.
- **Layout & Components:** Delivery Address summary, Itemized list, **Price Breakdown** (`Item Subtotal`, `Delivery Fee`, `Taxes (5% GST)`, **Grand Total**), Distance-based ETA, Allergen/Diet `PASS`/`WARN` badge, Budget Check banner (if `budget_check.passed == false`, shows exact overage in ₹), and `confirmation_id` expiry countdown (`5:00`).
- **Interactions:** *Proceed to Confirm* (or *Confirm & Place Order* if ≤ ₹2,000); *Edit Cart* to go back.
- **States:** Expired preview (`EXPIRED_CONFIRMATION_ID`) / stale preview (`STALE_PREVIEW`) banner with *Refresh Preview* button.

### 12. Order Confirmation (Explicit Human Gate)
- **Purpose:** Guarantee zero accidental or LLM-only orders by requiring explicit user action on the verified preview.
- **Layout & Components:** Focused `shadcn/ui` Dialog showing Restaurant, Grand Total (`₹`), Delivery Address, ETA, Safety Status, and explicit **"Confirm & Place Order"** primary orange button + *Cancel* secondary button.
- **Interactions:** For orders **≤ ₹2,000**, clicking **Confirm & Place Order** calls `place_order(confirmation_id)`. For orders **> ₹2,000**, transitions to Screen 13 (High-Value Second Confirmation).
- **States:** Submitting spinner (idempotent button lock to prevent double clicks); error alert if `confirmation_id` expired.

### 13. High-Value Order Second Confirmation (> ₹2,000)
- **Purpose:** Enforce the mandatory competition safety rule requiring a second explicit confirmation for orders exceeding ₹2,000.
- **Layout & Components:** Distinct amber/orange warning modal (`AlertDialog`):
  - High-visibility header: *"High-Value Order Confirmation (Above ₹2,000)"*
  - Exact bound total in large tabular numerals (e.g., `₹3,033.00`) + restaurant name + item count.
  - Explicit checkbox or confirmation prompt: *"I confirm I want to place this order for ₹3,033.00."*
  - Primary button: **"Yes, Confirm ₹3,033.00 Order"**.
- **Interactions:** Calls `POST /api/v1/orders/preview/{confirmation_id}/confirm-high-value` with `confirmed_grand_total_paise`, then immediately executes `place_order(confirmation_id)`.
- **States:** Amount-mismatch error handling; loading lock.

### 14. Order Tracking & Status Timeline (`/orders/[id]`)
- **Purpose:** Display live order progression driven by the Order Lifecycle Simulator and allow eligible cancellation.
- **Layout & Components:** Order ID (`ord-...`), Restaurant name, Remaining ETA badge, **5-Step Visual Timeline**:
  `PLACED` → `ACCEPTED` → `PREPARING` → `OUT_FOR_DELIVERY` → `DELIVERED` (or `CANCELLED` branch), Itemized receipt, and **Cancel Order** button (enabled only in `PLACED` or `ACCEPTED`, disabled with tooltip in `PREPARING`+).
- **Interactions:** Auto-polls/refreshes status; clicking *Cancel Order* opens reason prompt and calls `cancel_order`.
- **States:** Cancelled banner; `ORDER_NOT_CANCELLABLE` explanation if kitchen already started preparing.

### 15. Order History (`/orders`)
- **Purpose:** Allow users to review all past and active orders scoped to their account.
- **Layout & Components:** List of Order Summary Cards (Order ID, Date/Time, Restaurant, Item count, Grand Total ₹, Status pill) with *Track Order* / *View Receipt* link.
- **Interactions:** Clicking any card opens `/orders/[id]`.
- **States:** Empty state (*"No orders yet — start a chat with Genie"*); loading skeletons.

### 16. Error, Empty & Loading States (Global Patterns)
- **Purpose:** Ensure graceful degradation and zero fabricated data when errors occur.
- **Patterns:**
  - *Loading:* Shimmer skeletons matching card geometry; streaming typing dots + MCP tool pills in chat.
  - *Empty:* Friendly illustration + single clear next action (*Clear Filters*, *Ask Genie*).
  - *Error:* Non-technical banner with actionable retry (*"Genie couldn't reach the kitchen service. Retry"*) and specific inline safety/validation alerts (`RESTAURANT_CLOSED`, `ALLERGEN_SAFETY_BLOCK`, `DIET_VIOLATION`, `STALE_PREVIEW`).
