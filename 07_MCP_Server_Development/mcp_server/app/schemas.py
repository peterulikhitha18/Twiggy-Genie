from datetime import datetime, timezone
from typing import Annotated, Any, Literal, Optional
from uuid import UUID

from pydantic import AfterValidator, BaseModel, Field


def _ensure_utc(dt: datetime) -> datetime:
    """Ensure datetime is timezone-aware (UTC) for RFC 3339 JSON Schema date-time compliance."""
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


UtcDatetime = Annotated[datetime, AfterValidator(_ensure_utc)]

DietType = Literal["veg", "jain", "eggetarian", "nonveg"]
SafetyStatus = Literal["PASS", "WARN", "BLOCK"]


class RestaurantSchema(BaseModel):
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


class RestaurantSearchOutput(BaseModel):
    restaurants: list[RestaurantSchema]
    total_matches: int


class DishSchema(BaseModel):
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


class RestaurantMenuOutput(BaseModel):
    restaurant: RestaurantSchema
    dishes: list[DishSchema]
    total_dishes: int


class CartItemSchema(BaseModel):
    cart_item_id: UUID
    dish_id: str
    name: str
    quantity: int
    unit_price_paise: int
    unit_price_inr: float
    line_total_paise: int
    line_total_inr: float


class CartOutput(BaseModel):
    cart_id: UUID
    user_id: UUID
    restaurant_id: Optional[str] = None
    restaurant_name: Optional[str] = None
    version: int
    items: list[CartItemSchema]
    item_subtotal_paise: int
    item_subtotal_inr: float


class PriceBreakdownSchema(BaseModel):
    item_subtotal_paise: int
    delivery_fee_paise: int
    taxes_paise: int
    grand_total_paise: int
    grand_total_inr: float


class SafetyCheckSchema(BaseModel):
    status: SafetyStatus
    warnings: list[str] = Field(default_factory=list)


class BudgetCheckSchema(BaseModel):
    passed: bool
    budget_paise: Optional[int] = None
    delta_paise: Optional[int] = None


class OrderPreviewOutput(BaseModel):
    confirmation_id: UUID
    restaurant_id: str
    restaurant_name: str
    delivery_address_id: UUID
    delivery_address_snapshot: dict[str, Any]
    items: list[CartItemSchema]
    price_breakdown: PriceBreakdownSchema
    estimated_eta_minutes: int
    safety_check: SafetyCheckSchema
    budget_check: BudgetCheckSchema
    requires_high_value_reconfirmation: bool
    high_value_reconfirmed: bool
    status: str
    expires_at: UtcDatetime


class OrderItemSchema(BaseModel):
    order_item_id: UUID
    dish_id: str
    dish_name_snapshot: str
    quantity: int
    unit_price_paise: int
    line_total_paise: int


class OrderStatusHistorySchema(BaseModel):
    history_id: UUID
    status: str
    source: str
    note: Optional[str] = None
    changed_at: UtcDatetime


class OrderOutput(BaseModel):
    order_id: UUID
    user_id: UUID
    confirmation_id: UUID
    idempotency_key: str
    restaurant_id: str
    status: str
    cancellable: bool
    delivery_address_snapshot: dict[str, Any]
    price_breakdown: dict[str, Any]
    grand_total_paise: int
    grand_total_inr: float
    estimated_eta_minutes: int
    items: list[OrderItemSchema]
    status_history: list[OrderStatusHistorySchema]
    placed_at: UtcDatetime
    updated_at: UtcDatetime
