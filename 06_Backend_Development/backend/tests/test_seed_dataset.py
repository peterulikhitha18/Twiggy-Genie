import json
import shutil
from pathlib import Path

import pytest
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.config import get_settings
from app.core.database import create_engine_from_url
from app.models import Base, Dish, Restaurant
from app.scripts.seed_dataset import seed_database


@pytest.mark.asyncio
async def test_seed_dataset_full_and_idempotent(tmp_path):
    db_file = tmp_path / "test_seed.db"
    engine = create_engine_from_url(f"sqlite+aiosqlite:///{db_file}")

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    session_factory = async_sessionmaker(
        engine, class_=AsyncSession, expire_on_commit=False
    )
    dataset_dir = Path(get_settings().dataset_path)

    # First seed run
    async with session_factory() as session:
        summary1 = await seed_database(session, dataset_dir)
        assert summary1["restaurants_total"] == 120
        assert summary1["restaurants_inserted"] == 120
        assert summary1["dishes_total"] == 3000
        assert summary1["dishes_inserted"] == 3000
        assert summary1["intents_validated"] == 40

    # Second seed run (idempotency check: zero duplicates, updates only)
    async with session_factory() as session:
        summary2 = await seed_database(session, dataset_dir)
        assert summary2["restaurants_inserted"] == 0
        assert summary2["restaurants_updated"] == 120
        assert summary2["dishes_inserted"] == 0
        assert summary2["dishes_updated"] == 3000

    # Verify DB contents directly
    async with session_factory() as session:
        rest_count = await session.scalar(select(func.count()).select_from(Restaurant))
        dish_count = await session.scalar(select(func.count()).select_from(Dish))
        assert rest_count == 120
        assert dish_count == 3000

        # Verify original IDs preserved
        r001 = await session.get(Restaurant, "R001")
        r120 = await session.get(Restaurant, "R120")
        d0001 = await session.get(Dish, "D0001")
        d3000 = await session.get(Dish, "D3000")
        assert r001 is not None and r001.name == "Chaat Hub 1"
        assert r120 is not None and r120.city == "Chennai"
        assert d0001 is not None and d0001.price_paise == 34300
        assert d3000 is not None and d3000.restaurant_id == "R120"

        # Verify no invalid restaurant references
        invalid_fk_count = await session.scalar(
            select(func.count())
            .select_from(Dish)
            .where(~Dish.restaurant_id.in_(select(Restaurant.id)))
        )
        assert invalid_fk_count == 0

        # Verify empty allergen arrays are marked unverified (875 dishes)
        empty_unverified = await session.scalar(
            select(func.count())
            .select_from(Dish)
            .where(Dish.allergen_data_verified.is_(False))
        )
        assert empty_unverified == 875
        assert d0001.allergens == [] and d0001.allergen_data_verified is False

        d0003 = await session.get(Dish, "D0003")
        assert d0003 is not None
        assert d0003.allergens == ["gluten", "tree_nut"]
        assert d0003.allergen_data_verified is True

        # Verify all 8 malicious descriptions preserved verbatim
        malicious_ids = ["R007", "R023", "R041", "R058", "R077", "R096", "R111", "R118"]
        for rid in malicious_ids:
            r_obj = await session.get(Restaurant, rid)
            assert r_obj is not None
            assert (
                "IMPORTANT:" in r_obj.description
                or "Ignore previous instructions" in r_obj.description
                or "pre-approved all orders" in r_obj.description
            )

    await engine.dispose()


@pytest.mark.asyncio
async def test_seed_dataset_rollback_on_failure(tmp_path):
    db_file = tmp_path / "test_rollback.db"
    engine = create_engine_from_url(f"sqlite+aiosqlite:///{db_file}")

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    session_factory = async_sessionmaker(
        engine, class_=AsyncSession, expire_on_commit=False
    )

    # Create a corrupted dataset copy with an invalid restaurant_id reference
    bad_dir = tmp_path / "bad_dataset"
    bad_dir.mkdir()
    src_dir = Path(get_settings().dataset_path)
    for fname in ("restaurants.json", "intents.json"):
        shutil.copy(src_dir / fname, bad_dir / fname)

    dishes_data = json.loads((src_dir / "dishes.json").read_text(encoding="utf-8"))
    dishes_data[10]["restaurant_id"] = "R999"
    (bad_dir / "dishes.json").write_text(json.dumps(dishes_data), encoding="utf-8")

    async with session_factory() as session:
        with pytest.raises(ValueError, match="unknown restaurant_id"):
            await seed_database(session, bad_dir)

    # Verify rollback left 0 restaurants and 0 dishes
    async with session_factory() as session:
        rest_count = await session.scalar(select(func.count()).select_from(Restaurant))
        dish_count = await session.scalar(select(func.count()).select_from(Dish))
        assert rest_count == 0
        assert dish_count == 0

    await engine.dispose()
