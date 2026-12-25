# UI/UX Design System
## Twiggy Genie — AI-Powered Food Ordering Platform Using MCP
**Phase:** Phase 4 — UI/UX Design (Design Specification Only — Not Yet Implemented)  
**Document Version:** 1.0.0  
**Target Stack:** Next.js + React + TypeScript + Tailwind CSS + `shadcn/ui`  
**Last Updated:** 2026-12-22  

---

## 1. Visual Direction & Design Principles

- **Personality:** Warm, minimal, trustworthy food-tech startup aesthetic—inviting like a modern culinary concierge, never cluttered or over-decorated.
- **Core Rules:**
  - Warm cream canvas with crisp white cards, light beige borders, and soft orange primary accents.
  - Zero excessive gradients or distracting animations; subtle elevation (`shadow-sm`) and smooth micro-transitions (`150ms–200ms`).
  - **Safety-First Visibility:** Dietary tags (`veg`, `jain`, `egg`/`eggetarian`, `nonveg`), allergen warnings (`allergen_data_verified == false` or declared allergen blocks), closed-restaurant badges, `preview_order` breakdowns, and > ₹2,000 second confirmations are never hidden behind collapsed menus.
  - **Mobile-First, Desktop-Spacious:** Single-column + bottom-sheet cart on mobile; split-pane AI Chat + persistent Live Cart sidebar on desktop (`>= 1024px`).

---

## 2. Color Palette & Hex Tokens

| Token Name | Hex Code | Tailwind Equivalent | Usage |
| :--- | :--- | :--- | :--- |
| `--bg-canvas` | `#FBF8F3` | `bg-[#FBF8F3]` | Warm cream page background |
| `--bg-surface` | `#FFFFFF` | `bg-white` | Cards, modals, chat bubbles (assistant), cart drawer |
| `--bg-subtle` | `#F5EFE6` | `bg-[#F5EFE6]` | Suggested prompt chips, secondary panels, user chat tint |
| `--border-beige` | `#E8DFD1` | `border-[#E8DFD1]` | Card borders, dividers, input borders |
| `--accent-primary` | `#F97316` | `bg-orange-500` | Primary CTA buttons (Send, Add to Cart, Confirm & Place Order) |
| `--accent-primary-hover` | `#EA580C` | `hover:bg-orange-600` | Hover state for primary actions |
| `--accent-soft` | `#FFF7ED` | `bg-orange-50` | Active nav pill, tool-execution pill, selected option highlight |
| `--text-primary` | `#1F2937` | `text-gray-800` | Headings, dish names, prices, primary copy (WCAG AAA on white) |
| `--text-secondary` | `#57534E` | `text-stone-600` | Subtitles, cuisines, ETA metadata, helper text |
| `--text-muted` | `#78716C` | `text-stone-500` | Timestamps, placeholders |
| `--status-safe` | `#15803D` / `#DCFCE7` | `text-green-700 bg-green-100` | `PASS` allergen check, `Veg`, `Jain-Friendly`, `Open` |
| `--status-warn` | `#B45309` / `#FEF3C7` | `text-amber-700 bg-amber-100` | `WARN` (`allergen_data_verified: false`), > ₹2,000 re-confirm alert |
| `--status-danger` | `#B91C1C` / `#FEE2E2` | `text-red-700 bg-red-100` | `BLOCK` (`ALLERGEN_SAFETY_BLOCK`, `DIET_VIOLATION`), `Closed`, Cancel |
| `--status-info` | `#0369A1` / `#E0F2FE` | `text-sky-700 bg-sky-100` | `Eggetarian` / `Egg`, `Order Status` (`PLACED`–`OUT_FOR_DELIVERY`) |

---

## 3. Typography

- **Font Family:** `Plus Jakarta Sans` (headings/UI) + `Inter` (body/tables) + `JetBrains Mono` (order IDs, confirmation IDs, INR tabular numbers).
- **Numeric Rule:** Always use `tabular-nums` on prices (`₹343`), ETAs (`28 mins`), and totals (`₹3,033.00`) for clean vertical alignment.

| Role | Size / Line-Height | Weight | Usage |
| :--- | :--- | :--- | :--- |
| `Display / Hero` | `32px / 40px` (`text-3xl`) | `700` | Landing page hero headline |
| `H1 / Page Title` | `24px / 32px` (`text-2xl`) | `700` | Dashboard, Menu, Order Tracking headers |
| `H2 / Section` | `18px / 26px` (`text-lg`) | `600` | Modal titles, Cart header, Card group titles |
| `Body / Chat` | `15px / 22px` (`text-[15px]`) | `400` | Chat messages, dish descriptions |
| `Label / Meta` | `13px / 18px` (`text-[13px]`) | `500` | Dietary badges, ETA, rating, spice level |
| `Caption / ID` | `12px / 16px` (`text-xs`) | `500` | `R001`, `D0001`, `confirmation_id`, timestamps |

---

## 4. Spacing, Radii & Elevation

- **Spacing Scale:** `4px` base unit (`4, 8, 12, 16, 20, 24, 32, 48px`).
  - Card internal padding: `16px` (`p-4`) on mobile, `20px` (`p-5`) on desktop.
  - Section gap: `16px`–`24px`.
- **Border Radius:**
  - Cards & Modals: `16px` (`rounded-2xl`)
  - Buttons & Inputs: `12px` (`rounded-xl`)
  - Badges & Chips: `9999px` (`rounded-full`)
- **Shadows:**
  - Resting Card: `0 1px 3px rgba(31, 41, 55, 0.06)` (`shadow-sm` + `1px solid #E8DFD1`)
  - Modal / Drawer: `0 12px 32px rgba(31, 41, 55, 0.12)` (`shadow-xl`)

---

## 5. Component Styles

### 5.1 Buttons (`shadcn/ui` Button)
- **Primary (`bg-orange-500 text-white rounded-xl h-11 px-5 font-semibold`):** Used for *Ask Genie*, *Add to Cart*, *Preview Order*, *Confirm & Place Order*.
- **Secondary (`bg-white border border-[#E8DFD1] text-gray-800 rounded-xl h-11 px-4`):** Used for *View Menu*, *Edit Preferences*, *Back*.
- **Destructive (`bg-red-50 text-red-700 border border-red-200 rounded-xl h-10 px-4`):** Used for *Cancel Order*, *Clear Cart*.
- **Disabled State:** `opacity-50 cursor-not-allowed` (e.g., closed restaurant or blocked allergen).

### 5.2 Cards & Inputs
- **Cards:** White `#FFFFFF` surface, `1px solid #E8DFD1`, `rounded-2xl`, optional food thumbnail (`aspect-[16/10]`, `rounded-xl`, `object-cover` with clean fallback illustration).
- **Inputs:** `h-11`, `bg-white`, `border-[#E8DFD1]`, `focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500`.

### 5.3 Icons & Dietary Badges (`lucide-react`)
- **Dietary Indicators:**
  - `Veg`: Green square/dot badge (`#15803D`)
  - `Jain-Friendly`: Green leaf icon + `"Jain"` label (`#15803D`)
  - `Eggetarian / Egg`: Sky-blue egg icon (`#0369A1`)
  - `Non-Veg`: Red/brown triangle-dot badge (`#B91C1C`)
- **Spice Level (`0`–`5`):** `0` = *"No Spice"*, `1`–`5` = flame icons (`1` mild to `5` extra hot).
- **MCP Tool Activity Pill:** Soft orange pill (`bg-orange-50 text-orange-700 border-orange-200`) with subtle spinner/check icon (`Searching restaurants...`, `Checking allergens...`).
