# Low-Fidelity Wireframes
## Twiggy Genie — AI-Powered Food Ordering Platform Using MCP
**Phase:** Phase 4 — UI/UX Design (Design Specification Only — Not Yet Implemented)  
**Document Version:** 1.0.0  
**Last Updated:** 2026-12-22  

---

## 1. Navigation & Screen Flow Overview

```mermaid
flowchart LR
    L["Landing (/)"] --> S["Sign Up (/signup)"]
    L --> G["Login (/login)"]
    S --> C["AI Chat & Dashboard (/chat)"]
    G --> C
    C <--> P["Profile & Preferences (/profile)"]
    C <--> R["Restaurants (/restaurants)"]
    R --> M["Menu (/restaurants/id)"]
    C --> PV["Order Preview & Confirm Modal"]
    PV -->|> 2000 INR| HV["High-Value 2nd Confirm Modal"]
    PV -->|<= 2000 INR| T["Order Tracker (/orders/id)"]
    HV --> T
    C <--> H["Order History (/orders)"]
```

---

## 2. Desktop Main Dashboard & AI Chat + Live Cart (`/chat`, >= 1024px)

```text
+-----------------------------------------------------------------------------------+
| [Twiggy Genie]   City: Bengaluru | Veg | No Peanut [Edit]   [Restaurants] [Orders]|
+-----------------------------------------------------+-----------------------------+
| AI CHAT WORKSPACE (65%)                             | LIVE CART (35%)             |
|                                                     | Chaat Hub 1                 |
|  [Genie]: Hi! What are you craving today?           | --------------------------- |
|                                                     | Rava Upma            ₹343   |
|  [You]: Spicy veg under ₹300 in 30 mins, no peanut  | [-] 1 [+]            [Trash]|
|                                                     | --------------------------- |
|  (i) Running search_restaurants & get_menu...       | Subtotal:            ₹343   |
|                                                     |                             |
|  +-----------------------------------------------+  | [    Preview Order (CTA)  ] |
|  | Chaat Hub 1  * 4.7 * 28m * Open               |  |                             |
|  | [Idli Sambar] ₹286 | Veg | Jain                 |  |                             |
|  | (!) Allergens unverified                      |  |                             |
|  |                            [+ Add to Cart]    |  |                             |
|  +-----------------------------------------------+  |                             |
|                                                     |                             |
| [Chip: Jain lunch] [Chip: Dessert < ₹150]           |                             |
| [ Type your food request...              ] [ Send ] |                             |
+-----------------------------------------------------+-----------------------------+
```

---

## 3. Tablet (`768px–1023px`) & Mobile (`< 768px`) Responsive Layouts

- **Tablet (`768px–1023px`):** 2-column restaurant/menu grids; `/chat` uses full-width AI Chat with a toggleable right-side `Sheet` cart drawer (`w-80`) and persistent top summary bar.
- **Mobile (`< 768px`):** 1-column grids; `/chat` uses full-width chat with a sticky bottom cart bar that opens a bottom `Sheet` drawer.

```text
+-----------------------------------+
| [=] Twiggy Genie   [Veg | BLR]    |
+-----------------------------------+
| [Genie]: Hi! Ask me to find food  |
| respecting your diet & allergens. |
|                                   |
| [You]: Jain lunch in Mumbai       |
|                                   |
| (i) Running search_restaurants... |
| +-------------------------------+ |
| | Urban Kitchen * 4.5 * 25m     | |
| | Millet Khichdi * ₹273 * Jain  | |
| |               [+ Add to Cart] | |
| +-------------------------------+ |
|                                   |
| [ Type a message...     ] [Send]  |
+-----------------------------------+
| Cart: 1 item (₹273) [View Cart ^] |
+-----------------------------------+
```

---

## 4. Order Preview, Confirmation & > ₹2,000 Second Confirmation Modals

```text
+-----------------------------------------------+
| ORDER PREVIEW & CONFIRMATION                  |
| Restaurant: Royal Corner 4  |  ETA: 32 mins   |
| Deliver to: Default Address (Hyderabad)       |
| --------------------------------------------- |
| 10x Paneer Biryani                  ₹2,860.00 |
| Delivery Fee                           ₹30.00 |
| Taxes (5% GST)                        ₹143.00 |
| --------------------------------------------- |
| GRAND TOTAL                         ₹3,033.00 |
| [PASS] Diet: Veg  |  [WARN] Budget: ₹400      |
| (!) Order exceeds ₹2,000 — 2nd confirm needed |
| Confirmation ID: 9f8c2a10... (Expires 04:42)  |
| [ Edit Cart ]      [ Confirm & Place Order ]  |
+-----------------------------------------------+
                        |
                        v (Triggered when Grand Total > ₹2,000)
+-----------------------------------------------+
| (!) HIGH-VALUE ORDER CONFIRMATION (> ₹2,000)  |
|                                               |
| You are about to place an order for:          |
|                 ₹3,033.00                     |
| at Royal Corner 4 (10 items).                 |
|                                               |
| [x] I confirm placing this ₹3,033.00 order    |
| [ Go Back ]    [ Yes, Confirm ₹3,033.00 ]     |
+-----------------------------------------------+
```

---

## 5. Order Tracking & Status Timeline (`/orders/[id]`)

```text
+---------------------------------------------------------------+
| Order #ord-7712  |  Chaat Hub 1  |  ETA: ~22 mins remaining   |
| ------------------------------------------------------------- |
|  (✓) PLACED  --->  (●) ACCEPTED  --->  ( ) PREPARING          |
|                                              |                |
|                    DELIVERED ( )  <---  OUT_FOR_DELIVERY ( )  |
| ------------------------------------------------------------- |
| Items: 1x Idli Sambar (Special)                     ₹286.00   |
| Grand Total (incl. delivery & GST)                  ₹330.00   |
|                                                               |
| [ Cancel Order ]  (Enabled in PLACED / ACCEPTED only)         |
+---------------------------------------------------------------+
```
