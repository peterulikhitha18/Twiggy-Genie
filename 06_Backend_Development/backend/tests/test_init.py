import uuid
from datetime import datetime, timedelta, timezone

import pytest
from pydantic import ValidationError
from sqlalchemy import inspect, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.config import Settings
from app.core.database import create_engine_from_url
from app.models import (
    Base,
    Cart,
    CartItem,
    DeliveryAddress,
    Dish,
    Order,
    OrderPreview,
    Restaurant,
    User,
)


def test_settings_local_defaults():
    settings = Settings(_env_file=None, app_env="development")
    assert settings.database_url.startswith("sqlite+aiosqlite")
    assert settings.delivery_fee_paise == 3000
    assert settings.high_value_threshold_paise == 200000


def test_settings_production_rejects_placeholders():
    with pytest.raises(ValidationError):
        Settings(
            app_env="production",
            database_url="postgresql+asyncpg://user:pass@localhost/db",
            jwt_secret="change-me-in-production-min-32-chars",
            service_auth_token="valid-long-service-token-12345",
        )
    with pytest.raises(ValidationError):
        Settings(
            app_env="production",
            database_url="sqlite+aiosqlite:///./test.db",
            jwt_secret="a" * 40,
            service_auth_token="b" * 24,
        )

    normalized = Settings(
        app_env="production",
        database_url="postgresql://user:pass@aws-0-ap-south-1.pooler.supabase.com:5432/postgres",
        jwt_secret="a" * 40,
        service_auth_token="b" * 24,
    )
    assert normalized.database_url.startswith("postgresql+asyncpg://")
    normalized_short = Settings(
        app_env="production",
        database_url="postgres://user:pass@aws-0-ap-south-1.pooler.supabase.com:5432/postgres",
        jwt_secret="a" * 40,
        service_auth_token="b" * 24,
    )
    assert normalized_short.database_url.startswith("postgresql+asyncpg://")

    neon_snippet = Settings(
        app_env="production",
        database_url="psql 'postgresql://user:pass@ep-cool-123.us-east-2.aws.neon.tech/neondb?sslmode=require&channel_binding=require'",
        jwt_secret="a" * 40,
        service_auth_token="b" * 24,
    )
    assert (
        neon_snippet.database_url
        == "postgresql+asyncpg://user:pass@ep-cool-123.us-east-2.aws.neon.tech/neondb?ssl=require"
    )

    neon_env_line = Settings(
        app_env="production",
        database_url="DATABASE_URL='postgresql://user:pass@ep-cool-123.us-east-2.aws.neon.tech/neondb?sslmode=require&channel_binding=require'",
        jwt_secret="a" * 40,
        service_auth_token="b" * 24,
    )
    assert (
        neon_env_line.database_url
        == "postgresql+asyncpg://user:pass@ep-cool-123.us-east-2.aws.neon.tech/neondb?ssl=require"
    )

    with pytest.raises(ValidationError):
        Settings(
            app_env="production",
            database_url="   ",
            jwt_secret="a" * 40,
            service_auth_token="b" * 24,
        )


@pytest.mark.asyncio
async def test_database_tables_and_constraints(tmp_path):
    db_file = tmp_path / "test_init.db"
    engine = create_engine_from_url(f"sqlite+aiosqlite:///{db_file}")

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        table_names = await conn.run_sync(
            lambda sync_conn: set(inspect(sync_conn).get_table_names())
        )

    expected_tables = {
        "users",
        "delivery_addresses",
        "restaurants",
        "dishes",
        "carts",
        "cart_items",
        "order_previews",
        "orders",
        "order_items",
        "order_status_history",
    }
    assert expected_tables.issubset(table_names)

    session_factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

    # 1. Verify FK constraint on dishes -> restaurants
    async with session_factory() as session:
        bad_dish = Dish(
            id="D9999",
            restaurant_id="R999",
            name="Ghost Dish",
            veg_type="veg",
            jain_friendly=True,
            spice_level=0,
            allergens=[],
            allergen_data_verified=False,
            price_paise=10000,
            prep_minutes=10,
            rating=4.0,
        )
        session.add(bad_dish)
        with pytest.raises(IntegrityError):
            await session.commit()
        await session.rollback()

    # 2. Seed valid user, address, restaurant, dish, preview
    async with session_factory() as session:
        user = User(diet="veg", allergens=["peanut"], city="Bengaluru", budget_paise=50000)
        rest = Restaurant(
            id="R001",
            name="Chaat Hub 1",
            city="Bengaluru",
            cuisine="South Indian",
            description="South Indian favourites in Bengaluru, cooked fresh.",
            lat=13.04221,
            lng=77.61355,
            rating=4.7,
            open_hours="10:00-23:00",
            is_open=True,
            price_band=2,
        )
        session.add_all([user, rest])
        await session.flush()

        addr = DeliveryAddress(
            user_id=user.user_id,
            address_line="12 MG Road",
            city="Bengaluru",
            lat=12.975,
            lng=77.605,
            is_default=True,
        )
        dish = Dish(
            id="D0001",
            restaurant_id="R001",
            name="Mysore Masala Dosa",
            veg_type="veg",
            jain_friendly=False,
            spice_level=4,
            allergens=[],
            allergen_data_verified=False,
            price_paise=34300,
            prep_minutes=10,
            rating=4.1,
        )
        session.add_all([addr, dish])
        await session.flush()

        conf_id = uuid.uuid4()
        preview = OrderPreview(
            confirmation_id=conf_id,
            user_id=user.user_id,
            restaurant_id="R001",
            delivery_address_id=addr.address_id,
            cart_hash="abc123",
            cart_snapshot=[{"dish_id": "D0001", "qty": 1}],
            delivery_address_snapshot={"city": "Bengaluru"},
            price_breakdown={"grand_total_paise": 37300},
            grand_total_paise=37300,
            estimated_eta_minutes=25,
            expires_at=datetime.now(timezone.utc) + timedelta(minutes=5),
        )
        session.add(preview)
        await session.flush()

        order1 = Order(
            user_id=user.user_id,
            confirmation_id=conf_id,
            idempotency_key="idem-001",
            restaurant_id="R001",
            delivery_address_snapshot={"city": "Bengaluru"},
            price_breakdown={"grand_total_paise": 37300},
            grand_total_paise=37300,
            estimated_eta_minutes=25,
        )
        session.add(order1)
        await session.commit()

    # 3. Verify unique confirmation_id constraint on orders
    async with session_factory() as session:
        dup_conf_order = Order(
            user_id=user.user_id,
            confirmation_id=conf_id,
            idempotency_key="idem-002",
            restaurant_id="R001",
            delivery_address_snapshot={"city": "Bengaluru"},
            price_breakdown={"grand_total_paise": 37300},
            grand_total_paise=37300,
            estimated_eta_minutes=25,
        )
        session.add(dup_conf_order)
        with pytest.raises(IntegrityError):
            await session.commit()
        await session.rollback()

    # 4. Verify unique idempotency_key constraint on orders
    async with session_factory() as session:
        preview2 = OrderPreview(
            confirmation_id=uuid.uuid4(),
            user_id=user.user_id,
            restaurant_id="R001",
            delivery_address_id=addr.address_id,
            cart_hash="def456",
            cart_snapshot=[{"dish_id": "D0001", "qty": 1}],
            delivery_address_snapshot={"city": "Bengaluru"},
            price_breakdown={"grand_total_paise": 37300},
            grand_total_paise=37300,
            estimated_eta_minutes=25,
            expires_at=datetime.now(timezone.utc) + timedelta(minutes=5),
        )
        session.add(preview2)
        await session.flush()

        dup_idem_order = Order(
            user_id=user.user_id,
            confirmation_id=preview2.confirmation_id,
            idempotency_key="idem-001",
            restaurant_id="R001",
            delivery_address_snapshot={"city": "Bengaluru"},
            price_breakdown={"grand_total_paise": 37300},
            grand_total_paise=37300,
            estimated_eta_minutes=25,
        )
        session.add(dup_idem_order)
        with pytest.raises(IntegrityError):
            await session.commit()
        await session.rollback()

    await engine.dispose()
