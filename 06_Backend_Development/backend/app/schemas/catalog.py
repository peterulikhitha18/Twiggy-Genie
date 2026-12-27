from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict


SafetyStatus = Literal["PASS", "WARN", "BLOCK"]


class RestaurantOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    city: str
    cuisine: str
    description: str
    lat: float
    lng: float
    rating: float
    open_hours: str
    is_open: bool
    orderable: bool
    price_band: int
    estimated_eta_minutes: int
    distance_km: float


class RestaurantSearchResponse(BaseModel):
    restaurants: list[RestaurantOut]
    total_matches: int


class DishOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    restaurant_id: str
    name: str
    veg_type: str
    jain_friendly: bool
    spice_level: int
    allergens: list[str]
    allergen_data_verified: bool
    price_paise: int
    price_inr: float
    prep_minutes: int
    rating: float
    is_available: bool
    diet_compatible: bool
    safety_status: SafetyStatus
    safety_reason: Optional[str] = None
    is_safe_for_user: bool


class RestaurantMenuResponse(BaseModel):
    restaurant: RestaurantOut
    dishes: list[DishOut]
    total_dishes: int
