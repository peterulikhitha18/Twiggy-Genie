from uuid import UUID

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.user import User
from app.schemas.cart_order import (
    CancelOrderRequest,
    HighValueConfirmRequest,
    OrderOut,
    OrderPreviewOut,
    PlaceOrderRequest,
    PreviewOrderRequest,
)
from app.services.order_service import (
    cancel_user_order,
    confirm_high_value_preview,
    create_order_preview,
    get_order_owned,
    list_user_orders,
    place_order,
)

router = APIRouter(prefix="/api/v1/orders", tags=["Orders"])


@router.post("/preview", response_model=OrderPreviewOut)
async def preview_order(
    payload: PreviewOrderRequest = PreviewOrderRequest(),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> OrderPreviewOut:
    return await create_order_preview(db, current_user, payload.delivery_address_id)


@router.post("/preview/{confirmation_id}/confirm-high-value")
async def confirm_high_value(
    confirmation_id: UUID,
    payload: HighValueConfirmRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    preview = await confirm_high_value_preview(
        db, current_user, confirmation_id, payload.confirmed_grand_total_paise
    )
    return {
        "confirmation_id": str(preview.confirmation_id),
        "high_value_reconfirmed": preview.high_value_reconfirmed,
        "grand_total_paise": preview.grand_total_paise,
    }


@router.post("", response_model=OrderOut, status_code=status.HTTP_201_CREATED)
async def create_order(
    payload: PlaceOrderRequest,
    response: Response,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> OrderOut:
    order_out, created_new = await place_order(db, current_user, payload)
    if not created_new:
        response.status_code = status.HTTP_200_OK
    return order_out


@router.get("", response_model=list[OrderOut])
async def get_orders(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[OrderOut]:
    return await list_user_orders(db, current_user)


@router.get("/{order_id}", response_model=OrderOut)
async def track_order(
    order_id: UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> OrderOut:
    return await get_order_owned(db, current_user, order_id)


@router.post("/{order_id}/cancel", response_model=OrderOut)
async def cancel_order(
    order_id: UUID,
    payload: CancelOrderRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> OrderOut:
    return await cancel_user_order(db, current_user, order_id, payload)
