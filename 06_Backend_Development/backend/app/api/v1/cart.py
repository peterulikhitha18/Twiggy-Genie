from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.user import User
from app.schemas.cart_order import (
    AddToCartRequest,
    CartOut,
    UpdateCartItemRequest,
)
from app.services.cart_service import (
    add_item_to_cart,
    clear_user_cart,
    get_cart_view,
    remove_cart_item,
    update_cart_item_qty,
)

router = APIRouter(prefix="/api/v1/cart", tags=["Cart"])


@router.get("", response_model=CartOut)
async def view_cart(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> CartOut:
    return await get_cart_view(db, current_user)


@router.post("/items", response_model=CartOut)
async def add_to_cart(
    payload: AddToCartRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> CartOut:
    return await add_item_to_cart(db, current_user, payload)


@router.patch("/items/{cart_item_id}", response_model=CartOut)
async def update_cart_item(
    cart_item_id: UUID,
    payload: UpdateCartItemRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> CartOut:
    return await update_cart_item_qty(db, current_user, cart_item_id, payload)


@router.delete("/items/{cart_item_id}", response_model=CartOut)
async def delete_cart_item(
    cart_item_id: UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> CartOut:
    return await remove_cart_item(db, current_user, cart_item_id)


@router.delete("", response_model=CartOut)
async def clear_cart(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> CartOut:
    return await clear_user_cart(db, current_user)
