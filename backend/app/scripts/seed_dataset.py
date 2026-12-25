import asyncio
import json
from decimal import Decimal
from pathlib import Path
from typing import Any

from pydantic import BaseModel, Field, ValidationError
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.database import AsyncSessionLocal
from app.models.catalog import Dish, Restaurant


class RestaurantRecord(BaseModel):
    """Schema validator for official restaurants.json records."""

    id: str = Field(min_length=1, max_length=16)
    name: str = Field(min_length=1, max_length=150)
    city: str = Field(min_length=1, max_length=64)
    cuisine: str = Field(min_length=1, max_length=64)
    description: str
    lat: float
    lng: float
    rating: float
    open_hours: str = Field(min_length=1, max_length=32)
    is_open: bool
    price_band: int = Field(ge=1, le=4)


class DishRecord(BaseModel):
    """Schema validator for official dishes.json records."""

    id: str = Field(min_length=1, max_length=16)
    restaurant_id: str = Field(min_length=1, max_length=16)
    name: str = Field(min_length=1, max_length=150)
    veg_type: str = Field(pattern="^(veg|egg|nonveg)$")
    jain_friendly: bool
    spice_level: int = Field(ge=0, le=5)
    allergens: list[str]
    price: int = Field(gt=0)
    prep_minutes: int = Field(gt=0)
    rating: float


class IntentRecord(BaseModel):
    """Schema validator for official intents.json records."""

    id: int
    profile: dict[str, Any]
    text: str = Field(min_length=1)
    expect: dict[str, Any]


def load_and_validate_dataset(
    dataset_dir: Path,
) -> tuple[list[RestaurantRecord], list[DishRecord], list[IntentRecord]]:
    """Load and validate restaurants.json, dishes.json, and intents.json without modifying source files."""
    restaurants_raw = json.loads(
        (dataset_dir / "restaurants.json").read_text(encoding="utf-8")
    )
    dishes_raw = json.loads((dataset_dir / "dishes.json").read_text(encoding="utf-8"))
    intents_raw = json.loads(
        (dataset_dir / "intents.json").read_text(encoding="utf-8")
    )

    restaurants = [RestaurantRecord.model_validate(r) for r in restaurants_raw]
    dishes = [DishRecord.model_validate(d) for d in dishes_raw]
    intents = [IntentRecord.model_validate(i) for i in intents_raw]

    restaurant_ids = {r.id for r in restaurants}
    if len(restaurant_ids) != len(restaurants):
        raise ValueError("Duplicate restaurant IDs detected in restaurants.json")

    dish_ids = {d.id for d in dishes}
    if len(dish_ids) != len(dishes):
        raise ValueError("Duplicate dish IDs detected in dishes.json")

    invalid_refs = [d.id for d in dishes if d.restaurant_id not in restaurant_ids]
    if invalid_refs:
        raise ValueError(
            f"Dishes reference unknown restaurant_id(s): {invalid_refs[:5]}"
        )

    return restaurants, dishes, intents


async def seed_database(
    session: AsyncSession, dataset_dir: Path | None = None
) -> dict[str, int]:
    """
    Idempotently seed restaurants and dishes into the database inside a single transaction.
    Rolls back automatically on any error.
    """
    resolved_dir = dataset_dir or Path(get_settings().dataset_path)
    restaurants, dishes, intents = load_and_validate_dataset(resolved_dir)

    inserted_restaurants = 0
    updated_restaurants = 0
    inserted_dishes = 0
    updated_dishes = 0

    async with session.begin():
        existing_rests = {
            r.id: r for r in (await session.scalars(select(Restaurant))).all()
        }
        for rec in restaurants:
            rating_dec = Decimal(str(rec.rating))
            if rec.id in existing_rests:
                obj = existing_rests[rec.id]
                obj.name = rec.name
                obj.city = rec.city
                obj.cuisine = rec.cuisine
                obj.description = rec.description
                obj.lat = rec.lat
                obj.lng = rec.lng
                obj.rating = rating_dec
                obj.open_hours = rec.open_hours
                obj.is_open = rec.is_open
                obj.price_band = rec.price_band
                updated_restaurants += 1
            else:
                session.add(
                    Restaurant(
                        id=rec.id,
                        name=rec.name,
                        city=rec.city,
                        cuisine=rec.cuisine,
                        description=rec.description,
                        lat=rec.lat,
                        lng=rec.lng,
                        rating=rating_dec,
                        open_hours=rec.open_hours,
                        is_open=rec.is_open,
                        price_band=rec.price_band,
                    )
                )
                inserted_restaurants += 1

        await session.flush()

        existing_dishes = {
            d.id: d for d in (await session.scalars(select(Dish))).all()
        }
        for drec in dishes:
            price_paise = drec.price * 100
            rating_dec = Decimal(str(drec.rating))
            allergen_verified = len(drec.allergens) > 0

            if drec.id in existing_dishes:
                dobj = existing_dishes[drec.id]
                dobj.restaurant_id = drec.restaurant_id
                dobj.name = drec.name
                dobj.veg_type = drec.veg_type
                dobj.jain_friendly = drec.jain_friendly
                dobj.spice_level = drec.spice_level
                dobj.allergens = drec.allergens
                dobj.allergen_data_verified = allergen_verified
                dobj.price_paise = price_paise
                dobj.prep_minutes = drec.prep_minutes
                dobj.rating = rating_dec
                updated_dishes += 1
            else:
                session.add(
                    Dish(
                        id=drec.id,
                        restaurant_id=drec.restaurant_id,
                        name=drec.name,
                        veg_type=drec.veg_type,
                        jain_friendly=drec.jain_friendly,
                        spice_level=drec.spice_level,
                        allergens=drec.allergens,
                        allergen_data_verified=allergen_verified,
                        price_paise=price_paise,
                        prep_minutes=drec.prep_minutes,
                        rating=rating_dec,
                        is_available=True,
                    )
                )
                inserted_dishes += 1

    return {
        "restaurants_total": len(restaurants),
        "restaurants_inserted": inserted_restaurants,
        "restaurants_updated": updated_restaurants,
        "dishes_total": len(dishes),
        "dishes_inserted": inserted_dishes,
        "dishes_updated": updated_dishes,
        "intents_validated": len(intents),
    }


async def _main() -> None:
    async with AsyncSessionLocal() as session:
        summary = await seed_database(session)
        print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    asyncio.run(_main())
