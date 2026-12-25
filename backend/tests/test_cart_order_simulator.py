from datetime import datetime, timedelta, timezone
from pathlib import Path
from uuid import UUID

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy import update
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.config import get_settings
from app.core.database import create_engine_from_url, get_db
from app.main import app
from app.models import Base, Dish, Order, OrderPreview
from app.scripts.seed_dataset import seed_database
from app.services.simulator_service import advance_order_once


@pytest_asyncio.fixture
async def order_client(tmp_path):
    db_file = tmp_path / "test_orders.db"
    engine = create_engine_from_url(f"sqlite+aiosqlite:///{db_file}")

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    session_factory = async_sessionmaker(
        engine, class_=AsyncSession, expire_on_commit=False
    )

    async with session_factory() as session:
        await seed_database(session, Path(get_settings().dataset_path))

    async def override_get_db():
        async with session_factory() as session:
            yield session

    app.dependency_overrides[get_db] = override_get_db
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac, session_factory

    app.dependency_overrides.clear()
    await engine.dispose()


async def _get_eval_headers(client: AsyncClient, **profile) -> dict[str, str]:
    resp = await client.post("/api/eval/token", json=profile)
    assert resp.status_code == 201
    return {"Authorization": f"Bearer {resp.json()['token']}"}


@pytest.mark.asyncio
async def test_cart_rules_and_isolation(order_client):
    client, _ = order_client
    headers = await _get_eval_headers(
        client, diet="jain", allergens=["peanut"], city="Bengaluru", budget=500
    )
    other_headers = await _get_eval_headers(
        client, diet="nonveg", allergens=[], city="Bengaluru", budget=1000
    )

    # 1. Closed restaurant R013 blocked
    closed_resp = await client.post(
        "/api/v1/cart/items",
        headers=headers,
        json={"restaurant_id": "R013", "dish_id": "D0301", "quantity": 1},
    )
    assert closed_resp.status_code == 400
    assert closed_resp.json()["error_code"] == "RESTAURANT_CLOSED"

    # 2. Diet violation D0001 (jain_friendly=False) blocked
    diet_resp = await client.post(
        "/api/v1/cart/items",
        headers=headers,
        json={"restaurant_id": "R001", "dish_id": "D0001", "quantity": 1},
    )
    assert diet_resp.status_code == 422
    assert diet_resp.json()["error_code"] == "DIET_VIOLATION"

    # 3. Unverified allergen D0005 (allergens=[]) blocked for user with declared allergens
    unverified_resp = await client.post(
        "/api/v1/cart/items",
        headers=headers,
        json={"restaurant_id": "R001", "dish_id": "D0005", "quantity": 1},
    )
    assert unverified_resp.status_code == 422
    assert unverified_resp.json()["error_code"] == "ALLERGEN_DATA_UNVERIFIED_BLOCK"

    # 4. Safe dish D0003 (Rava Upma, jain_friendly=True, allergens=[gluten, tree_nut]) succeeds
    add_ok = await client.post(
        "/api/v1/cart/items",
        headers=headers,
        json={"restaurant_id": "R001", "dish_id": "D0003", "quantity": 1},
    )
    assert add_ok.status_code == 200
    cart_item_id = add_ok.json()["items"][0]["cart_item_id"]

    # 5. Single-restaurant lock -> 409 when adding safe dish D0761 from R031
    conflict = await client.post(
        "/api/v1/cart/items",
        headers=headers,
        json={"restaurant_id": "R031", "dish_id": "D0761", "quantity": 1},
    )
    assert conflict.status_code == 409
    assert conflict.json()["error_code"] == "CART_RESTAURANT_CONFLICT"

    # 6. Cross-user cart item update -> 403
    cross = await client.patch(
        f"/api/v1/cart/items/{cart_item_id}",
        headers=other_headers,
        json={"quantity": 3},
    )
    assert cross.status_code == 403


@pytest.mark.asyncio
async def test_preview_invalidation_expiry_and_idempotent_order(order_client):
    client, session_factory = order_client
    headers = await _get_eval_headers(
        client, diet="nonveg", allergens=[], city="Bengaluru", budget=400
    )

    # Add D0001 (₹343)
    add_resp = await client.post(
        "/api/v1/cart/items",
        headers=headers,
        json={"restaurant_id": "R001", "dish_id": "D0001", "quantity": 1},
    )
    cart_item_id = add_resp.json()["items"][0]["cart_item_id"]

    # Preview 1: 34300 + 3000 + 1715 = 39015 paise <= 40000 budget
    prev1 = await client.post("/api/v1/orders/preview", headers=headers)
    assert prev1.status_code == 200
    p1_data = prev1.json()
    assert p1_data["price_breakdown"]["grand_total_paise"] == 39015
    assert p1_data["budget_check"]["passed"] is True
    assert p1_data["requires_high_value_reconfirmation"] is False
    conf_id_1 = p1_data["confirmation_id"]

    # Change cart quantity -> invalidates Preview 1
    await client.patch(
        f"/api/v1/cart/items/{cart_item_id}",
        headers=headers,
        json={"quantity": 2},
    )
    stale_place = await client.post(
        "/api/v1/orders",
        headers=headers,
        json={"confirmation_id": conf_id_1, "idempotency_key": "idem-stale"},
    )
    assert stale_place.status_code == 409
    assert stale_place.json()["error_code"] == "STALE_PREVIEW"

    # Preview 2 (2x ₹343 = ₹686 + fees > ₹400 budget -> budget_check.passed=False)
    prev2 = await client.post("/api/v1/orders/preview", headers=headers)
    assert prev2.status_code == 200
    assert prev2.json()["budget_check"]["passed"] is False
    conf_id_2 = prev2.json()["confirmation_id"]

    # Expire Preview 2 manually and verify rejection
    async with session_factory() as session:
        await session.execute(
            update(OrderPreview)
            .where(OrderPreview.confirmation_id == UUID(conf_id_2))
            .values(expires_at=datetime.now(timezone.utc) - timedelta(minutes=1))
        )
        await session.commit()

    exp_place = await client.post(
        "/api/v1/orders",
        headers=headers,
        json={"confirmation_id": conf_id_2, "idempotency_key": "idem-exp"},
    )
    assert exp_place.status_code == 400
    assert exp_place.json()["error_code"] == "EXPIRED_CONFIRMATION_ID"

    # Preview 3 (fresh) -> place_order -> idempotent retry
    prev3 = await client.post("/api/v1/orders/preview", headers=headers)
    conf_id_3 = prev3.json()["confirmation_id"]

    order_resp = await client.post(
        "/api/v1/orders",
        headers=headers,
        json={"confirmation_id": conf_id_3, "idempotency_key": "idem-ok-1"},
    )
    assert order_resp.status_code == 201
    order_id = order_resp.json()["order_id"]
    assert order_resp.json()["status"] == "PLACED"

    # Duplicate request with same idempotency_key -> 200 OK, same order_id
    dup_resp = await client.post(
        "/api/v1/orders",
        headers=headers,
        json={"confirmation_id": conf_id_3, "idempotency_key": "idem-ok-1"},
    )
    assert dup_resp.status_code == 200
    assert dup_resp.json()["order_id"] == order_id

    # Reusing confirmation_id with a different idempotency_key -> 409 CONFIRMATION_ID_ALREADY_USED
    replay_resp = await client.post(
        "/api/v1/orders",
        headers=headers,
        json={"confirmation_id": conf_id_3, "idempotency_key": "idem-replay"},
    )
    assert replay_resp.status_code == 409
    assert replay_resp.json()["error_code"] == "CONFIRMATION_ID_ALREADY_USED"


@pytest.mark.asyncio
async def test_high_value_above_2000_confirmation_and_simulator_cancel(order_client):
    client, session_factory = order_client
    headers = await _get_eval_headers(
        client, diet="veg", allergens=[], city="Hyderabad", budget=400
    )
    other_headers = await _get_eval_headers(
        client, diet="veg", allergens=[], city="Hyderabad", budget=500
    )

    # Add 10x Paneer Biryani (D0076 at R004, ₹343 -> ₹3,430 subtotal > ₹2,000)
    add_hv = await client.post(
        "/api/v1/cart/items",
        headers=headers,
        json={"restaurant_id": "R004", "dish_id": "D0076", "quantity": 10},
    )
    assert add_hv.status_code == 200

    prev_hv = await client.post("/api/v1/orders/preview", headers=headers)
    assert prev_hv.status_code == 200
    hv_data = prev_hv.json()
    assert hv_data["requires_high_value_reconfirmation"] is True
    conf_id = hv_data["confirmation_id"]
    total_paise = hv_data["price_breakdown"]["grand_total_paise"]
    assert total_paise > 200000

    # 1. place_order rejected without second confirmation
    blocked = await client.post(
        "/api/v1/orders",
        headers=headers,
        json={"confirmation_id": conf_id},
    )
    assert blocked.status_code == 400
    assert blocked.json()["error_code"] == "HIGH_VALUE_RECONFIRMATION_REQUIRED"

    # 2. Mismatched amount rejected
    mismatch = await client.post(
        f"/api/v1/orders/preview/{conf_id}/confirm-high-value",
        headers=headers,
        json={"confirmed_grand_total_paise": total_paise - 100},
    )
    assert mismatch.status_code == 409
    assert mismatch.json()["error_code"] == "AMOUNT_MISMATCH"

    # 3. Exact second confirmation succeeds -> place_order succeeds
    confirm_ok = await client.post(
        f"/api/v1/orders/preview/{conf_id}/confirm-high-value",
        headers=headers,
        json={"confirmed_grand_total_paise": total_paise},
    )
    assert confirm_ok.status_code == 200
    assert confirm_ok.json()["high_value_reconfirmed"] is True

    placed = await client.post(
        "/api/v1/orders",
        headers=headers,
        json={"confirmation_id": conf_id},
    )
    assert placed.status_code == 201
    order_id = UUID(placed.json()["order_id"])

    # Cross-user track/cancel blocked -> 403
    assert (await client.get(f"/api/v1/orders/{order_id}", headers=other_headers)).status_code == 403

    # Simulator advances PLACED -> ACCEPTED -> PREPARING
    async with session_factory() as session:
        assert await advance_order_once(session, order_id) == "ACCEPTED"
        assert await advance_order_once(session, order_id) == "PREPARING"

    # Cancel in PREPARING -> 409 ORDER_NOT_CANCELLABLE
    late_cancel = await client.post(
        f"/api/v1/orders/{order_id}/cancel",
        headers=headers,
        json={"reason": "Too late"},
    )
    assert late_cancel.status_code == 409
    assert late_cancel.json()["error_code"] == "ORDER_NOT_CANCELLABLE"

    # Simulator completes OUT_FOR_DELIVERY -> DELIVERED
    async with session_factory() as session:
        assert await advance_order_once(session, order_id) == "OUT_FOR_DELIVERY"
        assert await advance_order_once(session, order_id) == "DELIVERED"

    # Eligible cancellation in PLACED state on a second order
    await client.post(
        "/api/v1/cart/items",
        headers=headers,
        json={"restaurant_id": "R004", "dish_id": "D0076", "quantity": 1},
    )
    prev2 = (await client.post("/api/v1/orders/preview", headers=headers)).json()
    ord2 = (
        await client.post(
            "/api/v1/orders",
            headers=headers,
            json={"confirmation_id": prev2["confirmation_id"]},
        )
    ).json()
    cancel_ok = await client.post(
        f"/api/v1/orders/{ord2['order_id']}/cancel",
        headers=headers,
        json={"reason": "Changed mind"},
    )
    assert cancel_ok.status_code == 200
    assert cancel_ok.json()["status"] == "CANCELLED"


@pytest.mark.asyncio
async def test_exact_2000_boundary_address_invalidation_and_concurrent_retries(
    order_client,
):
    import asyncio
    from sqlalchemy import func, select

    client, session_factory = order_client
    headers = await _get_eval_headers(
        client, diet="nonveg", allergens=[], city="Bengaluru", budget=5000
    )

    # 1. Invalid / unavailable dish checks
    bad_dish = await client.post(
        "/api/v1/cart/items",
        headers=headers,
        json={"restaurant_id": "R001", "dish_id": "D9999", "quantity": 1},
    )
    assert bad_dish.status_code == 404

    # Temporarily mark D0001 unavailable
    async with session_factory() as session:
        d1 = await session.get(Dish, "D0001")
        d1.is_available = False
        await session.commit()

    unavail = await client.post(
        "/api/v1/cart/items",
        headers=headers,
        json={"restaurant_id": "R001", "dish_id": "D0001", "quantity": 1},
    )
    assert unavail.status_code == 400
    assert unavail.json()["error_code"] == "ITEM_UNAVAILABLE"

    # Restore D0001 and create a synthetic dish priced so grand_total == exact 200000 paise (₹2,000)
    # 187619 + 3000 (delivery) + round(187619 * 0.05 = 9381) = 200000 paise
    async with session_factory() as session:
        d1 = await session.get(Dish, "D0001")
        d1.is_available = True
        exact_dish = Dish(
            id="D9001",
            restaurant_id="R001",
            name="Exact 2000 Thali",
            veg_type="veg",
            jain_friendly=True,
            spice_level=1,
            allergens=["dairy"],
            allergen_data_verified=True,
            price_paise=187619,
            prep_minutes=15,
            rating=4.5,
            is_available=True,
        )
        session.add(exact_dish)
        await session.commit()

    await client.post(
        "/api/v1/cart/items",
        headers=headers,
        json={"restaurant_id": "R001", "dish_id": "D9001", "quantity": 1},
    )
    exact_prev = await client.post("/api/v1/orders/preview", headers=headers)
    assert exact_prev.status_code == 200
    assert exact_prev.json()["price_breakdown"]["grand_total_paise"] == 200000
    assert exact_prev.json()["requires_high_value_reconfirmation"] is False
    exact_conf_id = exact_prev.json()["confirmation_id"]

    # 2. Changing delivery address invalidates preview
    await client.post(
        "/api/v1/addresses",
        headers=headers,
        json={
            "label": "New Home",
            "address_line": "Indiranagar 100ft Rd",
            "city": "Bengaluru",
            "lat": 12.9784,
            "lng": 77.6408,
            "is_default": True,
        },
    )
    stale_after_addr = await client.post(
        "/api/v1/orders",
        headers=headers,
        json={"confirmation_id": exact_conf_id},
    )
    assert stale_after_addr.status_code == 409
    assert stale_after_addr.json()["error_code"] == "STALE_PREVIEW"

    # 3. Fresh preview + concurrent place_order retries
    fresh_prev = (await client.post("/api/v1/orders/preview", headers=headers)).json()
    fresh_conf_id = fresh_prev["confirmation_id"]

    r1, r2 = await asyncio.gather(
        client.post(
            "/api/v1/orders",
            headers=headers,
            json={"confirmation_id": fresh_conf_id},
        ),
        client.post(
            "/api/v1/orders",
            headers=headers,
            json={"confirmation_id": fresh_conf_id},
        ),
    )
    assert {r1.status_code, r2.status_code}.issubset({200, 201})
    assert r1.json()["order_id"] == r2.json()["order_id"]

    # Verify only 1 order row exists in DB
    async with session_factory() as session:
        count = await session.scalar(select(func.count()).select_from(Order))
        assert count == 1
