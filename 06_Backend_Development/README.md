# Phase 6 — Backend Development (`06_Backend_Development/backend`)

The **Twiggy Commerce Backend** is the authoritative source of truth for catalog data, dietary/allergen safety, distance-based ETAs, deterministic paise pricing, single-use `confirmation_id` quotes, high-value (`> ₹2,000`) second confirmation, and the 5-stage Order Lifecycle Simulator.

## Structure
- `backend/app/core/` — Configuration (`config.py` with Neon/PostgreSQL URL normalization), async SQLAlchemy engine (`database.py`), Argon2 & JWT security (`security.py`).
- `backend/app/models/` — 10 SQLAlchemy tables (`users`, `delivery_addresses`, `restaurants`, `dishes`, `carts`, `cart_items`, `order_previews`, `orders`, `order_items`, `order_status_history`).
- `backend/app/services/` — Catalog search & distance ETA (`catalog_service.py`), diet/allergen safety (`safety_service.py`), cart & preview/order FSM (`cart_service.py`, `order_service.py`), and background stage simulator (`simulator.py`).
- `backend/app/api/` — Versioned `/api/v1/*` routes plus `POST /api/eval/token`, `/health`, and `/ready`.
- `backend/app/scripts/` — Idempotent dataset seeder (`seed_dataset.py` for 120 restaurants and 3,000 dishes) and 40-intent evaluation runner (`run_official_eval.py`).
- `backend/alembic/` — Database migrations (`8903394fb76b_initial_schema.py`).
- `backend/tests/` — Automated Pytest suite (`20 passed, 0 failed`).
