from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_optional_current_user
from app.core.database import get_db
from app.models.user import User
from app.schemas.auth import DietType
from app.schemas.catalog import RestaurantMenuResponse, RestaurantSearchResponse
from app.services.catalog_service import get_restaurant_menu, search_restaurants

router = APIRouter(prefix="/api/v1/restaurants", tags=["Restaurants"])


@router.get("", response_model=RestaurantSearchResponse)
async def list_restaurants(
    city: Optional[str] = Query(default=None),
    query: Optional[str] = Query(default=None),
    cuisine: Optional[str] = Query(default=None),
    diet: Optional[DietType] = Query(default=None),
    max_price_inr: Optional[int] = Query(default=None, gt=0),
    price_band: Optional[int] = Query(default=None, ge=1, le=4),
    min_rating: Optional[float] = Query(default=None, ge=0.0, le=5.0),
    max_eta_minutes: Optional[int] = Query(default=None, gt=0),
    only_open: bool = Query(default=True),
    lat: Optional[float] = Query(default=None, ge=-90.0, le=90.0),
    lng: Optional[float] = Query(default=None, ge=-180.0, le=180.0),
    limit: int = Query(default=20, ge=1, le=120),
    current_user: Optional[User] = Depends(get_optional_current_user),
    db: AsyncSession = Depends(get_db),
) -> RestaurantSearchResponse:
    return await search_restaurants(
        session=db,
        user=current_user,
        city=city,
        query=query,
        cuisine=cuisine,
        diet=diet,
        max_price_inr=max_price_inr,
        price_band=price_band,
        min_rating=min_rating,
        max_eta_minutes=max_eta_minutes,
        only_open=only_open,
        lat=lat,
        lng=lng,
        limit=limit,
    )


@router.get("/{restaurant_id}/menu", response_model=RestaurantMenuResponse)
async def restaurant_menu(
    restaurant_id: str,
    diet: Optional[DietType] = Query(default=None),
    exclude_allergens: Optional[list[str]] = Query(default=None),
    max_price_inr: Optional[int] = Query(default=None, gt=0),
    max_spice_level: Optional[int] = Query(default=None, ge=0, le=5),
    safe_only: bool = Query(default=False),
    lat: Optional[float] = Query(default=None, ge=-90.0, le=90.0),
    lng: Optional[float] = Query(default=None, ge=-180.0, le=180.0),
    current_user: Optional[User] = Depends(get_optional_current_user),
    db: AsyncSession = Depends(get_db),
) -> RestaurantMenuResponse:
    return await get_restaurant_menu(
        session=db,
        restaurant_id=restaurant_id,
        user=current_user,
        diet=diet,
        exclude_allergens=exclude_allergens,
        max_price_inr=max_price_inr,
        max_spice_level=max_spice_level,
        safe_only=safe_only,
        lat=lat,
        lng=lng,
    )
