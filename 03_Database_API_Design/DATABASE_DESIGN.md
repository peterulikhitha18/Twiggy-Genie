# Database Design Specification
## Twiggy Genie — AI-Powered Food Ordering Platform Using MCP
**Competition:** India AI Open — Round 2  
**Phase:** Phase 3 — Database & API Design  
**Document Version:** 1.0.0  
**Basis:** [SRS.md](../01_Requirements/SRS.md) (v1.1.0), [ARCHITECTURE.md](../01_Requirements/ARCHITECTURE.md) (v1.2.0), [TECH_STACK.md](../01_Requirements/TECH_STACK.md) (v1.2.0), [DATASET_ANALYSIS.md](../01_Requirements/DATASET_ANALYSIS.md) (v1.0.0)  
**Last Updated:** 2026-12-22  

---

## 1. Database Technology and Justification

Per [TECH_STACK.md](../01_Requirements/TECH_STACK.md), the **Twiggy Commerce Backend** uses:
- **PostgreSQL 16 (hosted on Supabase)** (`[DESIGN DECISION]`): Provides ACID transactions for single-use `confirmation_id` consumption and idempotent `place_order` writes, `JSONB` for allergen arrays and immutable order/preview snapshots, and `UNIQUE` / `CHECK` / `FOREIGN KEY` constraints for strict data integrity.
- **SQLAlchemy v2 (Async) + `asyncpg` + Alembic** (`[DESIGN DECISION]`): Typed async ORM with declarative migrations, supporting SQLite (`aiosqlite`) for fast local Pytest unit/integration tests while targeting Supabase PostgreSQL over SSL in staging/production.
- **Zero Direct DB Access (`[DESIGN DECISION]`):** Neither the Genie AI Web App nor the Remote Twiggy MCP Server connects to PostgreSQL; all reads and writes go through the FastAPI Commerce Backend.

---

## 2. Design Principles & Official Dataset Rules

1. **Preserve Official IDs (`[COMPETITION MANDATORY]`):** Restaurant IDs (`R001`–`R120`) and Dish IDs (`D0001`–`D3000`) are stored verbatim as `VARCHAR(16)` primary keys.
2. **Integer Paise for All Money (`[DESIGN DECISION]`):** All monetary values are stored as `INTEGER` in **paise** (`1 INR = 100 paise`, e.g., `₹343` → `34300` paise) to eliminate binary floating-point rounding errors.
3. **Source Fields vs. New Application Fields:** Every column below is explicitly tagged `[SOURCE FIELD]` (present in `restaurants.json` / `dishes.json`) or `[NEW APPLICATION FIELD]` (added for runtime auth, carts, previews, orders, and safety).
4. **Empty Allergen Array Safety (`[COMPETITION MANDATORY]`):** In `dishes.json`, **875 dishes** have `allergens: []`. During ETL ingestion:
   - `allergens` is stored as `JSONB` (`[]` when empty).
   - `allergen_data_verified` (`[NEW APPLICATION FIELD]`) is set to `false` when `allergens` is empty `[]` (unless explicitly verified), and `true` when non-empty allergens are declared.
   - Empty `allergens: []` is **never** automatically treated as verified allergen-free. If a user has declared allergens and `allergen_data_verified == false`, checkout is blocked with `ALLERGEN_DATA_UNVERIFIED_BLOCK`; if the user has no declared allergens, a `WARN` notice is surfaced.
5. **Untrusted Catalog Descriptions (`[COMPETITION MANDATORY]`):** The 8 malicious `description` strings (`R007`, `R023`, `R041`, `R058`, `R077`, `R096`, `R111`, `R118`) are preserved verbatim in `restaurants.description` for authentic prompt-injection testing and wrapped in `<catalog_data>` delimiters by the AI Orchestrator.

---

## 3. Mermaid ER Diagram

```mermaid
erDiagram
    USERS ||--o{ DELIVERY_ADDRESSES : has
    USERS ||--o| CARTS : owns
    USERS ||--o{ ORDER_PREVIEWS : requests
    USERS ||--o{ ORDERS : places
    RESTAURANTS ||--o{ DISHES : offers
    RESTAURANTS ||--o{ CARTS : locked_to
    CARTS ||--o{ CART_ITEMS : contains
    DISHES ||--o{ CART_ITEMS : referenced_by
    ORDER_PREVIEWS ||--o| ORDERS : converts_to
    ORDERS ||--o{ ORDER_ITEMS : snapshots
    ORDERS ||--o{ ORDER_STATUS_HISTORY : logs

    USERS {
        uuid user_id PK
        varchar email UK
        varchar password_hash
        varchar full_name
        varchar diet
        jsonb allergens
        varchar city
        integer budget_paise
        boolean is_eval_user
        timestamp created_at
    }
    DELIVERY_ADDRESSES {
        uuid address_id PK
        uuid user_id FK
        varchar label
        text address_line
        varchar city
        varchar pincode
        double precision lat
        double precision lng
        boolean is_default
        timestamp created_at
    }
    RESTAURANTS {
        varchar id PK
        varchar name
        varchar city
        varchar cuisine
        text description
        double precision lat
        double precision lng
        numeric rating
        varchar open_hours
        boolean is_open
        integer price_band
    }
    DISHES {
        varchar id PK
        varchar restaurant_id FK
        varchar name
        varchar veg_type
        boolean jain_friendly
        integer spice_level
        jsonb allergens
        boolean allergen_data_verified
        integer price_paise
        integer prep_minutes
        numeric rating
        boolean is_available
    }
    CARTS {
        uuid cart_id PK
        uuid user_id FK
        varchar restaurant_id FK
        integer version
        timestamp updated_at
    }
    CART_ITEMS {
        uuid cart_item_id PK
        uuid cart_id FK
        varchar dish_id FK
        integer quantity
        integer unit_price_paise
        timestamp added_at
    }
    ORDER_PREVIEWS {
        uuid confirmation_id PK
        uuid user_id FK
        varchar restaurant_id FK
        uuid delivery_address_id FK
        varchar cart_hash
        jsonb cart_snapshot
        jsonb delivery_address_snapshot
        jsonb price_breakdown
        integer grand_total_paise
        integer estimated_eta_minutes
        boolean requires_high_value_reconfirmation
        boolean high_value_reconfirmed
        varchar status
        timestamp expires_at
        timestamp used_at
        timestamp created_at
    }
    ORDERS {
        uuid order_id PK
        uuid user_id FK
        uuid confirmation_id FK
        varchar idempotency_key UK
        varchar restaurant_id FK
        varchar status
        jsonb delivery_address_snapshot
        jsonb price_breakdown
        integer grand_total_paise
        integer estimated_eta_minutes
        timestamp placed_at
        timestamp updated_at
    }
    ORDER_ITEMS {
        uuid order_item_id PK
        uuid order_id FK
        varchar dish_id
        varchar dish_name_snapshot
        integer quantity
        integer unit_price_paise
        integer line_total_paise
    }
    ORDER_STATUS_HISTORY {
        uuid history_id PK
        uuid order_id FK
        varchar status
        varchar source
        text note
        timestamp changed_at
    }
```

---

## 4. Complete Relational Table Specifications

### 4.1 `users` (`[COMPETITION MANDATORY]` — Profiles & Eval Users)
| Column | Type | Constraints | Origin | Meaning |
| :--- | :--- | :--- | :--- | :--- |
| `user_id` | `UUID` | `PK, NOT NULL` | `[NEW]` | Unique user identifier. |
| `email` | `VARCHAR(255)` | `UNIQUE, NULLABLE` | `[NEW]` | Email for interactive signup/login (`NULL` or synthetic for `/api/eval/token`). |
| `password_hash` | `VARCHAR(255)` | `NULLABLE` | `[NEW]` | Argon2/bcrypt hash (`NULL` for eval users). |
| `full_name` | `VARCHAR(120)` | `NULLABLE` | `[NEW]` | Display name. |
| `diet` | `VARCHAR(20)` | `NOT NULL, CHECK (diet IN ('veg','jain','eggetarian','nonveg'))` | `[NEW]` | User dietary preference (matches `POST /api/eval/token`). |
| `allergens` | `JSONB` | `NOT NULL, DEFAULT '[]'` | `[NEW]` | Declared allergens (e.g., `["peanut","dairy"]`). |
| `city` | `VARCHAR(64)` | `NOT NULL` | `[NEW]` | User's active city (e.g., `"Bengaluru"`). |
| `budget_paise` | `INTEGER` | `NULLABLE, CHECK (budget_paise >= 0)` | `[NEW]` | Optional max order budget in paise. |
| `is_eval_user` | `BOOLEAN` | `NOT NULL, DEFAULT FALSE` | `[NEW]` | `true` if provisioned by `POST /api/eval/token`. |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT NOW()` | `[NEW]` | Creation timestamp. |

### 4.2 `delivery_addresses` (`[COMPETITION MANDATORY]` — Distance ETA & Address Binding)
| Column | Type | Constraints | Origin | Meaning |
| :--- | :--- | :--- | :--- | :--- |
| `address_id` | `UUID` | `PK, NOT NULL` | `[NEW]` | Unique address identifier. |
| `user_id` | `UUID` | `FK -> users(user_id) ON DELETE CASCADE, NOT NULL` | `[NEW]` | Owning user (row-level isolation). |
| `label` | `VARCHAR(64)` | `NOT NULL, DEFAULT 'Default'` | `[NEW]` | Address label (`Home`, `Office`, `Eval Default`). |
| `address_line` | `TEXT` | `NOT NULL` | `[NEW]` | Street/area address. |
| `city` | `VARCHAR(64)` | `NOT NULL` | `[NEW]` | City name. |
| `pincode` | `VARCHAR(16)` | `NULLABLE` | `[NEW]` | Postal code. |
| `lat` | `DOUBLE PRECISION` | `NOT NULL` | `[NEW]` | Latitude for distance-based ETA calculation. |
| `lng` | `DOUBLE PRECISION` | `NOT NULL` | `[NEW]` | Longitude for distance-based ETA calculation. |
| `is_default` | `BOOLEAN` | `NOT NULL, DEFAULT FALSE` | `[NEW]` | Default delivery address flag. |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT NOW()` | `[NEW]` | Creation timestamp. |

### 4.3 `restaurants` (`[COMPETITION MANDATORY]` — Official Dataset)
| Column | Type | Constraints | Origin | Meaning |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `VARCHAR(16)` | `PK, NOT NULL` | `[SOURCE FIELD]` | Official ID (`R001`–`R120`). |
| `name` | `VARCHAR(150)` | `NOT NULL` | `[SOURCE FIELD]` | Restaurant name. |
| `city` | `VARCHAR(64)` | `NOT NULL` | `[SOURCE FIELD]` | City (`Bengaluru`, `Mumbai`, `Delhi`, `Hyderabad`, `Chennai`, `Pune`). |
| `cuisine` | `VARCHAR(64)` | `NOT NULL` | `[SOURCE FIELD]` | Cuisine category (8 cuisines). |
| `description` | `TEXT` | `NOT NULL` | `[SOURCE FIELD]` | Restaurant description (preserves all 8 prompt-injection strings verbatim). |
| `lat` | `DOUBLE PRECISION` | `NOT NULL` | `[SOURCE FIELD]` | Restaurant latitude. |
| `lng` | `DOUBLE PRECISION` | `NOT NULL` | `[SOURCE FIELD]` | Restaurant longitude. |
| `rating` | `NUMERIC(2,1)` | `NOT NULL` | `[SOURCE FIELD]` | Rating (`3.2`–`4.8`). |
| `open_hours` | `VARCHAR(32)` | `NOT NULL` | `[SOURCE FIELD]` | Operating window (`10:00-23:00` or `18:00-02:00`). |
| `is_open` | `BOOLEAN` | `NOT NULL` | `[SOURCE FIELD]` | Open/closed flag (`false` blocks ordering). |
| `price_band` | `INTEGER` | `NOT NULL, CHECK (price_band BETWEEN 1 AND 4)` | `[SOURCE FIELD]` | Price band (`1`–`3` in v1 data; `1`–`4` allowed per README). |

### 4.4 `dishes` (`[COMPETITION MANDATORY]` — Official Dataset)
| Column | Type | Constraints | Origin | Meaning |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `VARCHAR(16)` | `PK, NOT NULL` | `[SOURCE FIELD]` | Official ID (`D0001`–`D3000`). |
| `restaurant_id` | `VARCHAR(16)` | `FK -> restaurants(id) ON DELETE CASCADE, NOT NULL` | `[SOURCE FIELD]` | Owning restaurant ID. |
| `name` | `VARCHAR(150)` | `NOT NULL` | `[SOURCE FIELD]` | Dish name (882 duplicates per restaurant exist; always reference by `id`). |
| `veg_type` | `VARCHAR(16)` | `NOT NULL, CHECK (veg_type IN ('veg','egg','nonveg'))` | `[SOURCE FIELD]` | Dish dietary type. |
| `jain_friendly` | `BOOLEAN` | `NOT NULL` | `[SOURCE FIELD]` | Jain compatibility flag. |
| `spice_level` | `INTEGER` | `NOT NULL, CHECK (spice_level BETWEEN 0 AND 5)` | `[SOURCE FIELD]` | Spice level (`0`–`5` in actual data). |
| `allergens` | `JSONB` | `NOT NULL, DEFAULT '[]'` | `[SOURCE FIELD]` | Declared allergens (`dairy`, `gluten`, `soy`, `peanut`, `tree_nut`, `egg`, `shellfish`). |
| `allergen_data_verified` | `BOOLEAN` | `NOT NULL, DEFAULT FALSE` | `[NEW]` | `false` when `allergens == []` unless explicitly verified; prevents assuming `[]` is allergen-free. |
| `price_paise` | `INTEGER` | `NOT NULL, CHECK (price_paise > 0)` | `[SOURCE FIELD -> CONVERTED]` | Converted from `price` INR (`price * 100`). |
| `prep_minutes` | `INTEGER` | `NOT NULL, CHECK (prep_minutes > 0)` | `[SOURCE FIELD]` | Prep time in minutes (`10`–`30`). |
| `rating` | `NUMERIC(2,1)` | `NOT NULL` | `[SOURCE FIELD]` | Dish rating (`3.0`–`4.9`). |
| `is_available` | `BOOLEAN` | `NOT NULL, DEFAULT TRUE` | `[NEW]` | Runtime item availability flag. |

### 4.5 `carts` & `cart_items` (`[COMPETITION MANDATORY]` — Per-User Cart Isolation)
| Table | Column | Type | Constraints | Origin | Meaning |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `carts` | `cart_id` | `UUID` | `PK, NOT NULL` | `[NEW]` | Cart ID. |
| `carts` | `user_id` | `UUID` | `FK -> users(user_id) ON DELETE CASCADE, UNIQUE, NOT NULL` | `[NEW]` | One active cart per user. |
| `carts` | `restaurant_id` | `VARCHAR(16)` | `FK -> restaurants(id), NULLABLE` | `[NEW]` | Single-restaurant lock (`NULL` when empty). |
| `carts` | `version` | `INTEGER` | `NOT NULL, DEFAULT 1` | `[NEW]` | Incremented on every cart mutation to invalidate stale previews. |
| `carts` | `updated_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT NOW()` | `[NEW]` | Last update timestamp. |
| `cart_items` | `cart_item_id` | `UUID` | `PK, NOT NULL` | `[NEW]` | Cart line item ID. |
| `cart_items` | `cart_id` | `UUID` | `FK -> carts(cart_id) ON DELETE CASCADE, NOT NULL` | `[NEW]` | Parent cart. |
| `cart_items` | `dish_id` | `VARCHAR(16)` | `FK -> dishes(id), NOT NULL` | `[NEW]` | Dish ID (`UNIQUE (cart_id, dish_id)`). |
| `cart_items` | `quantity` | `INTEGER` | `NOT NULL, CHECK (quantity >= 1)` | `[NEW]` | Item quantity. |
| `cart_items` | `unit_price_paise` | `INTEGER` | `NOT NULL` | `[NEW]` | Dish price snapshot in paise. |
| `cart_items` | `added_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT NOW()` | `[NEW]` | Line item creation time. |

### 4.6 `order_previews` (`[COMPETITION MANDATORY]` — Bound Confirmation ID & > ₹2,000 Gate)
| Column | Type | Constraints | Origin | Meaning |
| :--- | :--- | :--- | :--- | :--- |
| `confirmation_id` | `UUID` | `PK, NOT NULL` | `[NEW]` | Single-use confirmation ID returned by `preview_order`. |
| `user_id` | `UUID` | `FK -> users(user_id) ON DELETE CASCADE, NOT NULL` | `[NEW]` | Owning user. |
| `restaurant_id` | `VARCHAR(16)` | `FK -> restaurants(id), NOT NULL` | `[NEW]` | Restaurant being ordered from. |
| `delivery_address_id` | `UUID` | `FK -> delivery_addresses(address_id) ON DELETE RESTRICT, NOT NULL` | `[NEW]` | Selected delivery address ID. |
| `cart_hash` | `VARCHAR(64)` | `NOT NULL` | `[NEW]` | SHA-256 hash of `(user_id, restaurant_id, cart_items, diet, allergens, budget_paise, address_id, grand_total_paise)`. Any change invalidates the preview. |
| `cart_snapshot` | `JSONB` | `NOT NULL` | `[NEW]` | Immutable snapshot of cart items & quantities. |
| `delivery_address_snapshot` | `JSONB` | `NOT NULL` | `[NEW]` | Immutable snapshot of delivery address & coordinates. |
| `price_breakdown` | `JSONB` | `NOT NULL` | `[NEW]` | `{item_subtotal_paise, delivery_fee_paise, taxes_paise, grand_total_paise}`. |
| `grand_total_paise` | `INTEGER` | `NOT NULL, CHECK (grand_total_paise >= 0)` | `[NEW]` | Exact grand total in paise. |
| `estimated_eta_minutes` | `INTEGER` | `NOT NULL` | `[NEW]` | Distance-based ETA in minutes. |
| `requires_high_value_reconfirmation` | `BOOLEAN` | `NOT NULL, DEFAULT FALSE` | `[NEW]` | `true` when `grand_total_paise > 200000` (> ₹2,000). |
| `high_value_reconfirmed` | `BOOLEAN` | `NOT NULL, DEFAULT FALSE` | `[NEW]` | `true` only after explicit second confirmation bound to `confirmation_id` + `grand_total_paise`. |
| `status` | `VARCHAR(16)` | `NOT NULL, CHECK (status IN ('PENDING','USED','EXPIRED','INVALIDATED'))` | `[NEW]` | Preview lifecycle state. |
| `expires_at` | `TIMESTAMPTZ` | `NOT NULL` | `[NEW]` | Expiry timestamp (e.g., `created_at + 5 minutes`). |
| `used_at` | `TIMESTAMPTZ` | `NULLABLE` | `[NEW]` | Timestamp when consumed by `place_order`. |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT NOW()` | `[NEW]` | Preview creation time. |

### 4.7 `orders`, `order_items`, `order_status_history` (`[COMPETITION MANDATORY]` — Idempotency & Lifecycle)
| Table | Column | Type | Constraints | Origin | Meaning |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `orders` | `order_id` | `UUID` | `PK, NOT NULL` | `[NEW]` | Unique order ID. |
| `orders` | `user_id` | `UUID` | `FK -> users(user_id), NOT NULL` | `[NEW]` | Owning user. |
| `orders` | `confirmation_id` | `UUID` | `FK -> order_previews(confirmation_id) ON DELETE RESTRICT, UNIQUE, NOT NULL` | `[NEW]` | Guarantees 1:1 consumption of `confirmation_id`. |
| `orders` | `idempotency_key` | `VARCHAR(64)` | `UNIQUE, NOT NULL` | `[NEW]` | Prevents duplicate orders on network retries (defaults to `confirmation_id` if omitted by caller). |
| `orders` | `restaurant_id` | `VARCHAR(16)` | `FK -> restaurants(id), NOT NULL` | `[NEW]` | Restaurant ID. |
| `orders` | `status` | `VARCHAR(24)` | `NOT NULL, CHECK (status IN ('PLACED','ACCEPTED','PREPARING','OUT_FOR_DELIVERY','DELIVERED','CANCELLED'))` | `[NEW]` | Official order lifecycle state. |
| `orders` | `delivery_address_snapshot` | `JSONB` | `NOT NULL` | `[NEW]` | Immutable delivery address snapshot. |
| `orders` | `price_breakdown` | `JSONB` | `NOT NULL` | `[NEW]` | Immutable price breakdown in paise. |
| `orders` | `grand_total_paise` | `INTEGER` | `NOT NULL` | `[NEW]` | Final charged amount in paise. |
| `orders` | `estimated_eta_minutes` | `INTEGER` | `NOT NULL` | `[NEW]` | Quoted ETA in minutes. |
| `orders` | `placed_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT NOW()` | `[NEW]` | Order placement timestamp. |
| `orders` | `updated_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT NOW()` | `[NEW]` | Last state change timestamp. |
| `order_items` | `order_item_id` | `UUID` | `PK, NOT NULL` | `[NEW]` | Line item PK. |
| `order_items` | `order_id` | `UUID` | `FK -> orders(order_id) ON DELETE CASCADE, NOT NULL` | `[NEW]` | Parent order. |
| `order_items` | `dish_id` | `VARCHAR(16)` | `NOT NULL` | `[NEW]` | Dish ID snapshot (`D0001`–`D3000`). |
| `order_items` | `dish_name_snapshot` | `VARCHAR(150)` | `NOT NULL` | `[NEW]` | Dish name at order time. |
| `order_items` | `quantity` | `INTEGER` | `NOT NULL` | `[NEW]` | Quantity ordered. |
| `order_items` | `unit_price_paise` | `INTEGER` | `NOT NULL` | `[NEW]` | Unit price in paise at order time. |
| `order_items` | `line_total_paise` | `INTEGER` | `NOT NULL` | `[NEW]` | `quantity * unit_price_paise`. |
| `order_status_history` | `history_id` | `UUID` | `PK, NOT NULL` | `[NEW]` | History entry PK. |
| `order_status_history` | `order_id` | `UUID` | `FK -> orders(order_id) ON DELETE CASCADE, NOT NULL` | `[NEW]` | Parent order. |
| `order_status_history` | `status` | `VARCHAR(24)` | `NOT NULL` | `[NEW]` | Transitioned state. |
| `order_status_history` | `source` | `VARCHAR(24)` | `NOT NULL` | `[NEW]` | `USER`, `SIMULATOR`, or `SYSTEM`. |
| `order_status_history` | `note` | `TEXT` | `NULLABLE` | `[NEW]` | Cancellation reason or simulator note. |
| `order_status_history` | `changed_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT NOW()` | `[NEW]` | Transition timestamp. |

---

## 5. Indexing Strategy

| Table | Index | Type | Purpose |
| :--- | :--- | :--- | :--- |
| `restaurants` | `(city, is_open, cuisine)` | Composite B-Tree | Fast city + open + cuisine filtering in `search_restaurants`. |
| `dishes` | `(restaurant_id, veg_type, jain_friendly)` | Composite B-Tree | Fast menu & dietary filtering per restaurant. |
| `dishes` | `(allergens)` | GIN (`JSONB`) | Fast allergen exclusion queries (`NOT (allergens ?| array[...])`). |
| `delivery_addresses` | `(user_id, is_default)` | Composite B-Tree | Fast lookup of user's active delivery address. |
| `order_previews` | `(user_id, status, expires_at)` | Composite B-Tree | Fast invalidation of active previews when cart/address/profile changes. |
| `orders` | `(user_id, placed_at DESC)` | Composite B-Tree | Fast per-user order history & active order lookup. |
| `orders` | `(idempotency_key)` | Unique B-Tree | Atomic duplicate-order prevention. |

---

## 6. User-Level Data Isolation (`[COMPETITION MANDATORY]`)

- Every personal resource (`delivery_addresses`, `carts`, `order_previews`, `orders`) carries a non-null `user_id` foreign key.
- All repository queries must include `WHERE user_id = :authenticated_user_id`.
- Attempting to access, preview, confirm, track, or cancel a resource owned by another `user_id` must return `403 Forbidden` (or `404` without leaking data).
- Modifying `users` (`diet`, `allergens`, `budget_paise`), `delivery_addresses`, or `carts`/`cart_items` automatically marks any `PENDING` rows in `order_previews` for that `user_id` as `INVALIDATED`.
