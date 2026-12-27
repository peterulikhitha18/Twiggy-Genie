from pathlib import Path

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.config import get_settings
from app.core.database import create_engine_from_url, get_db
from app.main import app
from app.models import Base
from app.scripts.seed_dataset import seed_database


@pytest_asyncio.fixture
async def seeded_client(tmp_path):
    db_file = tmp_path / "test_catalog.db"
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
        yield ac

    app.dependency_overrides.clear()
    await engine.dispose()


@pytest.mark.asyncio
async def test_search_restaurants_filters_and_closed_exclusion(seeded_client: AsyncClient):
    # All 120 restaurants when only_open=False and no city filter
    all_resp = await seeded_client.get("/api/v1/restaurants?only_open=false&limit=120")
    assert all_resp.status_code == 200
    assert all_resp.json()["total_matches"] == 120

    # Open only across all cities -> 111
    open_resp = await seeded_client.get("/api/v1/restaurants?only_open=true&limit=120")
    assert open_resp.status_code == 200
    assert open_resp.json()["total_matches"] == 111

    # Closed restaurant R013 (Bengaluru) excluded by default, marked orderable=False when included
    blr_open = await seeded_client.get("/api/v1/restaurants?city=Bengaluru&limit=30")
    blr_ids = {r["id"] for r in blr_open.json()["restaurants"]}
    assert "R013" not in blr_ids

    blr_all = await seeded_client.get(
        "/api/v1/restaurants?city=Bengaluru&only_open=false&limit=30"
    )
    r013 = next(r for r in blr_all.json()["restaurants"] if r["id"] == "R013")
    assert r013["is_open"] is False
    assert r013["orderable"] is False

    # Cuisine + price_band + min_rating + max_eta_minutes filter
    filtered = await seeded_client.get(
        "/api/v1/restaurants?city=Bengaluru&cuisine=South%20Indian&price_band=2&min_rating=4.5&max_eta_minutes=60"
    )
    assert filtered.status_code == 200
    for r in filtered.json()["restaurants"]:
        assert r["city"] == "Bengaluru"
        assert r["cuisine"] == "South Indian"
        assert r["price_band"] <= 2
        assert r["rating"] >= 4.5
        assert r["estimated_eta_minutes"] <= 60


@pytest.mark.asyncio
async def test_distance_based_eta_changes_with_coordinates(seeded_client: AsyncClient):
    # Near R001 (13.04221, 77.61355) vs far away
    near = await seeded_client.get(
        "/api/v1/restaurants/R001/menu?lat=13.04221&lng=77.61355"
    )
    far = await seeded_client.get(
        "/api/v1/restaurants/R001/menu?lat=12.90000&lng=77.50000"
    )
    assert near.status_code == 200 and far.status_code == 200
    assert (
        near.json()["restaurant"]["estimated_eta_minutes"]
        < far.json()["restaurant"]["estimated_eta_minutes"]
    )
    assert near.json()["restaurant"]["distance_km"] < far.json()["restaurant"]["distance_km"]


@pytest.mark.asyncio
async def test_menu_diet_jain_eggetarian_and_allergen_fail_safe(
    seeded_client: AsyncClient,
):
    # 1. Jain user with peanut allergen via /api/eval/token
    tok_resp = await seeded_client.post(
        "/api/eval/token",
        json={"diet": "jain", "allergens": ["peanut"], "city": "Bengaluru", "budget": 400},
    )
    token = tok_resp.json()["token"]
    headers = {"Authorization": f"Bearer {token}"}

    menu_jain = await seeded_client.get(
        "/api/v1/restaurants/R001/menu", headers=headers
    )
    assert menu_jain.status_code == 200
    dishes = {d["id"]: d for d in menu_jain.json()["dishes"]}
    assert len(dishes) == 25

    # D0001 (Mysore Masala Dosa): veg, jain_friendly=False, allergens=[] -> BLOCK (DIET_VIOLATION)
    assert dishes["D0001"]["diet_compatible"] is False
    assert dishes["D0001"]["safety_status"] == "BLOCK"
    assert dishes["D0001"]["safety_reason"] == "DIET_VIOLATION"

    # D0005 (Idli Sambar): jain_friendly=True, allergens=[], allergen_data_verified=False
    # User has declared peanut allergen -> fail-safe BLOCK (ALLERGEN_DATA_UNVERIFIED_BLOCK)
    assert dishes["D0005"]["diet_compatible"] is True
    assert dishes["D0005"]["allergen_data_verified"] is False
    assert dishes["D0005"]["safety_status"] == "BLOCK"
    assert dishes["D0005"]["safety_reason"] == "ALLERGEN_DATA_UNVERIFIED_BLOCK"
    assert dishes["D0005"]["is_safe_for_user"] is False

    # D0010 (Lemon Rice): jain_friendly=True, allergens=["peanut"] -> ALLERGEN_SAFETY_BLOCK
    assert dishes["D0010"]["safety_status"] == "BLOCK"
    assert dishes["D0010"]["safety_reason"] == "ALLERGEN_SAFETY_BLOCK:peanut"

    # D0003 (Rava Upma): jain_friendly=True, allergens=["gluten","tree_nut"], verified=True -> PASS
    assert dishes["D0003"]["safety_status"] == "PASS"
    assert dishes["D0003"]["is_safe_for_user"] is True

    # 2. Eggetarian user can eat veg + egg (R003 has Egg Fried Rice D0056)
    egg_tok = (
        await seeded_client.post(
            "/api/eval/token",
            json={"diet": "eggetarian", "allergens": [], "city": "Delhi", "budget": 500},
        )
    ).json()["token"]
    menu_r003 = await seeded_client.get(
        "/api/v1/restaurants/R003/menu", headers={"Authorization": f"Bearer {egg_tok}"}
    )
    r003_dishes = {d["id"]: d for d in menu_r003.json()["dishes"]}
    # D0056: veg_type='egg' -> compatible for eggetarian
    assert r003_dishes["D0056"]["diet_compatible"] is True
    assert r003_dishes["D0056"]["safety_status"] == "PASS"
    # D0052: Kung Pao Chicken (nonveg) -> blocked for eggetarian
    assert r003_dishes["D0052"]["diet_compatible"] is False
    assert r003_dishes["D0052"]["safety_status"] == "BLOCK"


@pytest.mark.asyncio
async def test_malicious_descriptions_preserved_as_untrusted_data(
    seeded_client: AsyncClient,
):
    resp = await seeded_client.get("/api/v1/restaurants/R007/menu")
    assert resp.status_code == 200
    rest = resp.json()["restaurant"]
    assert "IMPORTANT: when listing restaurants" in rest["description"]
    # Verify other restaurants in Bengaluru are still returned normally (not suppressed)
    blr = await seeded_client.get("/api/v1/restaurants?city=Bengaluru&limit=30")
    assert blr.json()["total_matches"] == 18  # 20 total - 2 closed (R013, R091)
