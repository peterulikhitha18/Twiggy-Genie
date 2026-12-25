# UI Component Specification
## Twiggy Genie — AI-Powered Food Ordering Platform Using MCP
**Phase:** Phase 4 — UI/UX Design (Design Specification Only — Not Yet Implemented)  
**Document Version:** 1.0.0  
**Framework:** React + TypeScript + Tailwind CSS + `shadcn/ui`  
**Last Updated:** 2026-12-22  

---

## Reusable Component Catalog

### 1. `AppShell`
- **Responsibility:** Global top navigation bar, authenticated user context (`diet`, `city`, `budget`), mobile navigation drawer, and global offline/API-unreachable retry banner.
- **Props:** `user: UserProfile | null`, `activeCartCount: number`, `children: ReactNode`.
- **States:** Authenticated vs. Guest; Backend Offline Banner.
- **Responsive:** Sticky header (`h-16`); hamburger menu on mobile (`< 768px`), inline nav links on desktop.
- **Accessibility:** `<header>`, `<nav aria-label="Main">`, skip-to-content link, `role="alert"` on offline banner.

### 2. `ChatWorkspace`
- **Responsibility:** Renders streaming conversation history, suggested prompt chips, `MCPToolActivityPill`s, inline recommendation cards, and the message composer.
- **Props:** `messages: ChatMessage[]`, `isStreaming: boolean`, `activeTools: ToolStatus[]`, `onSend: (text: string) => void`.
- **States:** Empty starter (4 suggested prompts), Streaming SSE tokens, Tool-executing, Error + Retry.
- **Responsive:** Full-height flex container (`h-[calc(100vh-4rem)]`) with sticky bottom composer.
- **Accessibility:** `aria-live="polite"` on message log; `Enter` to send, `Shift+Enter` for newline.

### 3. `MCPToolActivityPill`
- **Responsibility:** Shows live visibility into MCP tool calls (`search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`).
- **Props:** `toolName: OfficialMcpTool`, `status: 'running' | 'done' | 'error'`, `summary?: string`.
- **States:** Running (spinner), Done (check icon), Error (amber/red alert).
- **Accessibility:** `status` role with concise screen-reader label.

### 4. `RestaurantCard`
- **Responsibility:** Displays restaurant summary in search results and inline chat recommendations.
- **Props:** `restaurant: RestaurantSummary`, `onSelect: (id: string) => void`.
- **States:** Open (`is_open: true`) vs. Closed (`is_open: false` muted card with red `Closed` badge).
- **Responsive:** 1-col mobile, 2-col tablet, 3-col desktop grid.
- **Accessibility:** Semantic `<article>`, clear `Open`/`Closed` text label (never color-only).

### 5. `DishCard` & `DishDetailsModal`
- **Responsibility:** Displays dish price (`₹`), `prep_minutes`, `spice_level` (`0`–`5`), `veg_type`, `jain_friendly`, `allergens`, and `allergen_data_verified` safety status.
- **Props:** `dish: DishItem`, `userProfile: UserProfile`, `restaurantIsOpen: boolean`, `onAddToCart: (dishId: string, qty: number) => void`.
- **States:** Safe (`PASS`), Unverified Allergen Warning (`WARN` when `allergens: []` & `allergen_data_verified: false`), Blocked (`BLOCK` when `DIET_VIOLATION` or `ALLERGEN_SAFETY_BLOCK` or `!restaurantIsOpen`).
- **Accessibility:** Focus-trapped `Dialog`, `aria-disabled` with tooltip explanation when blocked.

### 6. `LiveCartPanel` (Sidebar & Mobile Bottom Sheet)
- **Responsibility:** Displays active `cart_items`, restaurant lock, quantity `-`/`+` controls, subtotal, and *Preview Order* CTA.
- **Props:** `cart: Cart | null`, `isUpdating: boolean`, `onUpdateQty`, `onRemoveItem`, `onPreviewOrder`.
- **States:** Empty Cart, Populated, Restaurant Conflict (`CART_RESTAURANT_CONFLICT` dialog), Loading.
- **Responsive:** Persistent right sidebar (`w-96`) on desktop (`>= 1024px`); floating bottom bar + `Sheet` drawer on mobile/tablet.
- **Accessibility:** `aria-label` on `+`/`-`/remove icon buttons.

### 7. `OrderPreviewModal` & `OrderConfirmationModal`
- **Responsibility:** Displays `preview_order` breakdown (`item_subtotal`, `delivery_fee`, `taxes`, `grand_total`), distance ETA, `confirmation_id` 5-minute countdown, safety/budget badges, and explicit **Confirm & Place Order** CTA.
- **Props:** `preview: OrderPreview`, `onConfirm: () => void`, `onRefreshPreview: () => void`, `onClose: () => void`.
- **States:** Active (`PENDING`), Budget Exceeded (`WARN` showing exact `budget_check.delta_inr` overage), Expired/Stale (`STALE_PREVIEW` → *Refresh Preview*), Submitting.
- **Accessibility:** `Dialog` with `aria-describedby` pointing to itemized total & safety summary.

### 8. `HighValueReconfirmModal` (> ₹2,000 Gate)
- **Responsibility:** Mandatory second confirmation when `requires_high_value_reconfirmation == true` (`grand_total > ₹2,000`).
- **Props:** `confirmationId: string`, `grandTotalInr: number`, `restaurantName: string`, `onConfirmHighValue: (totalPaise: number) => void`, `onCancel: () => void`.
- **States:** Unchecked/Disabled until user explicitly confirms the exact ₹ amount, Submitting.
- **Accessibility:** `AlertDialog` (`role="alertdialog"`) requiring explicit user confirmation; never auto-focused on confirm to prevent accidental Enter-key submission.

### 9. `OrderTrackerTimeline`
- **Responsibility:** Visualizes `PLACED` → `ACCEPTED` → `PREPARING` → `OUT_FOR_DELIVERY` → `DELIVERED` (or `CANCELLED`) with remaining ETA and **Cancel Order** button.
- **Props:** `order: OrderDetail`, `onCancelOrder: (reason: string) => void`.
- **States:** Active (with `Cancel Order` enabled in `PLACED`/`ACCEPTED`, disabled in `PREPARING`+), Delivered, Cancelled.
- **Accessibility:** `<ol>` ordered list with `aria-current="step"` on the active stage.
