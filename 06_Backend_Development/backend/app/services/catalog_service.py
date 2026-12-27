import math
from typing import Optional

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import AppError
from app.models.catalog import Dish, Restaurant
from app.models.user import DeliveryAddress, User
from app.schemas.catalog import (
    DishOut,
    RestaurantMenuResponse,
    RestaurantOut,
    RestaurantSearchResponse,
)
from app.services.auth_service import get_city_center_coords
from app.services.safety_service import evaluate_dish_safety, is_dish_diet_compatible


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Calculate great-circle distance in km between two (lat, lng) points."""
    r_km = 6371.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lng2 - lng1)
    a = (
        math.sin(dphi / 2.0) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2.0) ** 2
    )
    return 2.0 * r_km * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))


def compute_transit_minutes(distance_km: float) -> int:
    """Deterministic travel time assuming ~20 km/h city average, minimum 5 minutes."""
    return max(5, round(distance_km * 3.0))


async def resolve_user_coordinates(
    session: AsyncSession,
    user: Optional[User],
    lat: Optional[float],
    lng: Optional[float],
    city: Optional[str],
) -> tuple[float, float]:
    """Resolve coordinates from explicit query params -> user's default address -> city center."""
    if lat is not None and lng is not None:
        return lat, lng
    if user is not None:
        addr = await session.scalar(
            select(DeliveryAddress)
            .where(DeliveryAddress.user_id == user.user_id)
            .order_by(DeliveryAddress.is_default.desc(), DeliveryAddress.created_at.desc())
        )
        if addr is not None:
            return addr.lat, addr.lng
        return get_city_center_coords(city or user.city)
    return get_city_center_coords(city or "Bengaluru")


async def search_restaurants(
    session: AsyncSession,
    user: Optional[User],
    city: Optional[str] = None,
    query: Optional[str] = None,
    cuisine: Optional[str] = None,
    diet: Optional[str] = None,
    max_price_inr: Optional[int] = None,
    price_band: Optional[int] = None,
    min_rating: Optional[float] = None,
    max_eta_minutes: Optional[int] = None,
    only_open: bool = True,
    lat: Optional[float] = None,
    lng: Optional[float] = None,
    limit: int = 20,
) -> RestaurantSearchResponse:
    effective_city = city or (user.city if user is not None else None)
    effective_diet = diet or (user.diet if user is not None else None)
    user_lat, user_lng = await resolve_user_coordinates(
        session, user, lat, lng, effective_city
    )

    stmt = select(Restaurant)
    if effective_city:
        stmt = stmt.where(func.lower(Restaurant.city) == effective_city.strip().lower())
    if cuisine:
        stmt = stmt.where(func.lower(Restaurant.cuisine) == cuisine.strip().lower())
    if price_band is not None:
        stmt = stmt.where(Restaurant.price_band <= price_band)
    if min_rating is not None:
        stmt = stmt.where(Restaurant.rating >= min_rating)
    if only_open:
        stmt = stmt.where(Restaurant.is_open.is_(True))
    if query:
        pattern = f"%{query.strip().lower()}%"
        dish_match_rest_ids = (
            select(Dish.restaurant_id)
            .where(Dish.is_available.is_(True), func.lower(Dish.name).like(pattern))
        )
        stmt = stmt.where(
            func.lower(Restaurant.name).like(pattern)
            | func.lower(Restaurant.cuisine).like(pattern)
            | Restaurant.id.in_(dish_match_rest_ids)
        )

    restaurants = (await session.scalars(stmt.order_by(Restaurant.rating.desc()))).all()
    if not restaurants:
        return RestaurantSearchResponse(restaurants=[], total_matches=0)

    rest_ids = [r.id for r in restaurants]
    all_dishes = (
        await session.scalars(
            select(Dish).where(Dish.restaurant_id.in_(rest_ids), Dish.is_available.is_(True))
        )
    ).all()

    dishes_by_rest: dict[str, list[Dish]] = {rid: [] for rid in rest_ids}
    for d in all_dishes:
        dishes_by_rest[d.restaurant_id].append(d)

    matched: list[RestaurantOut] = []
    max_price_paise = max_price_inr * 100 if max_price_inr is not None else None

    for rest in restaurants:
        rest_dishes = dishes_by_rest.get(rest.id, [])
        if effective_diet or max_price_paise is not None:
            has_suitable_dish = any(
                is_dish_diet_compatible(d.veg_type, d.jain_friendly, effective_diet)
                and (max_price_paise is None or d.price_paise <= max_price_paise)
                for d in rest_dishes
            )
            if not has_suitable_dish:
                continue

        avg_prep = (
            round(sum(d.prep_minutes for d in rest_dishes) / len(rest_dishes))
            if rest_dishes
            else 20
        )
        dist_km = round(haversine_km(user_lat, user_lng, rest.lat, rest.lng), 2)
        eta_mins = avg_prep + compute_transit_minutes(dist_km)

        if max_eta_minutes is not None and eta_mins > max_eta_minutes:
            continue

        matched.append(
            RestaurantOut(
                id=rest.id,
                name=rest.name,
                city=rest.city,
                cuisine=rest.cuisine,
                description=rest.description,
                lat=rest.lat,
                lng=rest.lng,
                rating=float(rest.rating),
                open_hours=rest.open_hours,
                is_open=rest.is_open,
                orderable=rest.is_open,
                price_band=rest.price_band,
                estimated_eta_minutes=eta_mins,
                distance_km=dist_km,
            )
        )

    return RestaurantSearchResponse(
        restaurants=matched[:limit],
        total_matches=len(matched),
    )


async def get_restaurant_menu(
    session: AsyncSession,
    restaurant_id: str,
    user: Optional[User],
    diet: Optional[str] = None,
    exclude_allergens: Optional[list[str]] = None,
    max_price_inr: Optional[int] = None,
    max_spice_level: Optional[int] = None,
    safe_only: bool = False,
    lat: Optional[float] = None,
    lng: Optional[float] = None,
) -> RestaurantMenuResponse:
    rest = await session.get(Restaurant, restaurant_id)
    if rest is None:
        raise AppError(404, "RESTAURANT_NOT_FOUND", f"Restaurant '{restaurant_id}' not found.")

    effective_diet = diet or (user.diet if user is not None else None)
    effective_allergens = (
        exclude_allergens
        if exclude_allergens is not None
        else (list(user.allergens or []) if user is not None else [])
    )

    user_lat, user_lng = await resolve_user_coordinates(
        session, user, lat, lng, rest.city
    )

    stmt = select(Dish).where(Dish.restaurant_id == restaurant_id)
    if max_price_inr is not None:
        stmt = stmt.where(Dish.price_paise <= max_price_inr * 100)
    if max_spice_level is not None:
        stmt = stmt.where(Dish.spice_level <= max_spice_level)

    raw_dishes = (await session.scalars(stmt.order_by(Dish.id))).all()
    avg_prep = (
        round(sum(d.prep_minutes for d in raw_dishes) / len(raw_dishes))
        if raw_dishes
        else 20
    )
    dist_km = round(haversine_km(user_lat, user_lng, rest.lat, rest.lng), 2)
    eta_mins = avg_prep + compute_transit_minutes(dist_km)

    dish_outs: list[DishOut] = []
    for d in raw_dishes:
        diet_ok, safety_status, safety_reason, is_safe = evaluate_dish_safety(
            d, effective_diet, effective_allergens
        )
        if safe_only and safety_status == "BLOCK":
            continue
        dish_outs.append(
            DishOut(
                id=d.id,
                restaurant_id=d.restaurant_id,
                name=d.name,
                veg_type=d.veg_type,
                jain_friendly=d.jain_friendly,
                spice_level=d.spice_level,
                allergens=list(d.allergens or []),
                allergen_data_verified=d.allergen_data_verified,
                price_paise=d.price_paise,
                price_inr=round(d.price_paise / 100.0, 2),
                prep_minutes=d.prep_minutes,
                rating=float(d.rating),
                is_available=d.is_available,
                diet_compatible=diet_ok,
                safety_status=safety_status,
                safety_reason=safety_reason,
                is_safe_for_user=is_safe,
            )
        )

    rest_out = RestaurantOut(
        id=rest.id,
        name=rest.name,
        city=rest.city,
        cuisine=rest.cuisine,
        description=rest.description,
        lat=rest.lat,
        lng=rest.lng,
        rating=float(rest.rating),
        open_hours=rest.open_hours,
        is_open=rest.is_open,
        orderable=rest.is_open,
        price_band=rest.price_band,
        estimated_eta_minutes=eta_mins,
        distance_km=dist_km,
    )
    return RestaurantMenuResponse(
        restaurant=rest_out,
        dishes=dish_outs,
        total_dishes=len(dish_outs),
    )
