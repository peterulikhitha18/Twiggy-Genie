from datetime import datetime
from typing import Literal, Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class AddToCartRequest(BaseModel):
    restaurant_id: str = Field(min_length=1, max_length=16)
    dish_id: str = Field(min_length=1, max_length=16)
    quantity: int = Field(default=1, ge=1, le=100)
    replace_cart: bool = False


class UpdateCartItemRequest(BaseModel):
    quantity: int = Field(ge=1, le=100)


class CartItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    cart_item_id: UUID
    dish_id: str
    name: str
    quantity: int
    unit_price_paise: int
    unit_price_inr: float
    line_total_paise: int
    line_total_inr: float


class CartOut(BaseModel):
    cart_id: UUID
    user_id: UUID
    restaurant_id: Optional[str] = None
    restaurant_name: Optional[str] = None
    version: int
    items: list[CartItemOut]
    item_subtotal_paise: int
    item_subtotal_inr: float


class PreviewOrderRequest(BaseModel):
    delivery_address_id: Optional[UUID] = None


class PriceBreakdownOut(BaseModel):
    item_subtotal_paise: int
    delivery_fee_paise: int
    taxes_paise: int
    grand_total_paise: int
    grand_total_inr: float


class SafetyCheckOut(BaseModel):
    status: Literal["PASS", "WARN", "BLOCK"]
    warnings: list[str] = Field(default_factory=list)


class BudgetCheckOut(BaseModel):
    passed: bool
    budget_paise: Optional[int] = None
    delta_paise: Optional[int] = None


class OrderPreviewOut(BaseModel):
    confirmation_id: UUID
    restaurant_id: str
    restaurant_name: str
    delivery_address_id: UUID
    delivery_address_snapshot: dict
    items: list[CartItemOut]
    price_breakdown: PriceBreakdownOut
    estimated_eta_minutes: int
    safety_check: SafetyCheckOut
    budget_check: BudgetCheckOut
    requires_high_value_reconfirmation: bool
    high_value_reconfirmed: bool
    status: str
    expires_at: datetime


class HighValueConfirmRequest(BaseModel):
    confirmed_grand_total_paise: int = Field(gt=0)


class PlaceOrderRequest(BaseModel):
    confirmation_id: UUID
    idempotency_key: Optional[str] = Field(default=None, min_length=1, max_length=64)


class CancelOrderRequest(BaseModel):
    reason: str = Field(min_length=1, max_length=500)


class OrderItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    order_item_id: UUID
    dish_id: str
    dish_name_snapshot: str
    quantity: int
    unit_price_paise: int
    line_total_paise: int


class OrderStatusHistoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    history_id: UUID
    status: str
    source: str
    note: Optional[str] = None
    changed_at: datetime


class OrderOut(BaseModel):
    order_id: UUID
    user_id: UUID
    confirmation_id: UUID
    idempotency_key: str
    restaurant_id: str
    status: str
    cancellable: bool
    delivery_address_snapshot: dict
    price_breakdown: dict
    grand_total_paise: int
    grand_total_inr: float
    estimated_eta_minutes: int
    items: list[OrderItemOut]
    status_history: list[OrderStatusHistoryOut]
    placed_at: datetime
    updated_at: datetime
