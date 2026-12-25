from uuid import UUID

from sqlalchemy import delete, select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.exceptions import AppError
from app.models.cart import Cart, CartItem
from app.models.catalog import Dish, Restaurant
from app.models.order import OrderPreview
from app.models.user import User
from app.schemas.cart_order import (
    AddToCartRequest,
    CartItemOut,
    CartOut,
    UpdateCartItemRequest,
)
from app.services.safety_service import evaluate_dish_safety


async def _invalidate_pending_previews(session: AsyncSession, user_id: UUID) -> None:
    await session.execute(
        update(OrderPreview)
        .where(OrderPreview.user_id == user_id, OrderPreview.status == "PENDING")
        .values(status="INVALIDATED")
    )


async def _get_or_create_cart(session: AsyncSession, user_id: UUID) -> Cart:
    cart = await session.scalar(
        select(Cart)
        .options(selectinload(Cart.items))
        .execution_options(populate_existing=True)
        .where(Cart.user_id == user_id)
    )
    if cart is None:
        cart = Cart(user_id=user_id, restaurant_id=None, version=1, items=[])
        session.add(cart)
        await session.flush()
    return cart


async def _build_cart_out(session: AsyncSession, cart: Cart) -> CartOut:
    rest_name: str | None = None
    if cart.restaurant_id:
        rest = await session.get(Restaurant, cart.restaurant_id)
        rest_name = rest.name if rest else None

    dish_ids = [ci.dish_id for ci in cart.items]
    dishes_map: dict[str, Dish] = {}
    if dish_ids:
        rows = (await session.scalars(select(Dish).where(Dish.id.in_(dish_ids)))).all()
        dishes_map = {d.id: d for d in rows}

    item_outs: list[CartItemOut] = []
    subtotal_paise = 0
    for ci in cart.items:
        dish = dishes_map.get(ci.dish_id)
        line_paise = ci.quantity * ci.unit_price_paise
        subtotal_paise += line_paise
        item_outs.append(
            CartItemOut(
                cart_item_id=ci.cart_item_id,
                dish_id=ci.dish_id,
                name=dish.name if dish else ci.dish_id,
                quantity=ci.quantity,
                unit_price_paise=ci.unit_price_paise,
                unit_price_inr=round(ci.unit_price_paise / 100.0, 2),
                line_total_paise=line_paise,
                line_total_inr=round(line_paise / 100.0, 2),
            )
        )

    return CartOut(
        cart_id=cart.cart_id,
        user_id=cart.user_id,
        restaurant_id=cart.restaurant_id,
        restaurant_name=rest_name,
        version=cart.version,
        items=item_outs,
        item_subtotal_paise=subtotal_paise,
        item_subtotal_inr=round(subtotal_paise / 100.0, 2),
    )


async def get_cart_view(session: AsyncSession, user: User) -> CartOut:
    cart = await _get_or_create_cart(session, user.user_id)
    await session.commit()
    return await _build_cart_out(session, cart)


async def add_item_to_cart(
    session: AsyncSession, user: User, data: AddToCartRequest
) -> CartOut:
    rest = await session.get(Restaurant, data.restaurant_id)
    if rest is None:
        raise AppError(404, "RESTAURANT_NOT_FOUND", "Restaurant not found.")
    if not rest.is_open:
        raise AppError(
            400,
            "RESTAURANT_CLOSED",
            f"Restaurant '{rest.name}' is currently closed and cannot accept orders.",
        )

    dish = await session.get(Dish, data.dish_id)
    if dish is None or dish.restaurant_id != rest.id:
        raise AppError(404, "ITEM_UNAVAILABLE", "Dish not found at this restaurant.")
    if not dish.is_available:
        raise AppError(400, "ITEM_UNAVAILABLE", f"Dish '{dish.name}' is unavailable.")

    diet_ok, safety_status, safety_reason, _ = evaluate_dish_safety(
        dish, user.diet, list(user.allergens or [])
    )
    if not diet_ok:
        raise AppError(
            422,
            "DIET_VIOLATION",
            f"Dish '{dish.name}' violates your '{user.diet}' dietary preference.",
        )
    if safety_status == "BLOCK":
        code = (
            "ALLERGEN_DATA_UNVERIFIED_BLOCK"
            if safety_reason == "ALLERGEN_DATA_UNVERIFIED_BLOCK"
            else "ALLERGEN_SAFETY_BLOCK"
        )
        raise AppError(
            422,
            code,
            f"Dish '{dish.name}' is blocked by allergen safety rules ({safety_reason}).",
        )

    cart = await _get_or_create_cart(session, user.user_id)

    if cart.restaurant_id and cart.restaurant_id != rest.id and len(cart.items) > 0:
        if not data.replace_cart:
            raise AppError(
                409,
                "CART_RESTAURANT_CONFLICT",
                "Cart already contains items from another restaurant. Set replace_cart=true to replace.",
            )
        await session.execute(delete(CartItem).where(CartItem.cart_id == cart.cart_id))
        cart.items = []

    cart.restaurant_id = rest.id
    existing_item = next((i for i in cart.items if i.dish_id == dish.id), None)
    if existing_item is not None:
        existing_item.quantity += data.quantity
        existing_item.unit_price_paise = dish.price_paise
    else:
        new_item = CartItem(
            cart_id=cart.cart_id,
            dish_id=dish.id,
            quantity=data.quantity,
            unit_price_paise=dish.price_paise,
        )
        session.add(new_item)

    cart.version += 1
    await _invalidate_pending_previews(session, user.user_id)
    await session.commit()

    refreshed = await _get_or_create_cart(session, user.user_id)
    return await _build_cart_out(session, refreshed)


async def update_cart_item_qty(
    session: AsyncSession, user: User, cart_item_id: UUID, data: UpdateCartItemRequest
) -> CartOut:
    item = await session.get(CartItem, cart_item_id)
    if item is None:
        raise AppError(404, "CART_ITEM_NOT_FOUND", "Cart item not found.")

    cart = await session.get(Cart, item.cart_id)
    if cart is None or cart.user_id != user.user_id:
        raise AppError(403, "FORBIDDEN", "You cannot modify another user's cart.")

    item.quantity = data.quantity
    cart.version += 1
    await _invalidate_pending_previews(session, user.user_id)
    await session.commit()

    refreshed = await _get_or_create_cart(session, user.user_id)
    return await _build_cart_out(session, refreshed)


async def remove_cart_item(
    session: AsyncSession, user: User, cart_item_id: UUID
) -> CartOut:
    item = await session.get(CartItem, cart_item_id)
    if item is None:
        raise AppError(404, "CART_ITEM_NOT_FOUND", "Cart item not found.")

    cart = await session.get(Cart, item.cart_id)
    if cart is None or cart.user_id != user.user_id:
        raise AppError(403, "FORBIDDEN", "You cannot modify another user's cart.")

    await session.delete(item)
    await session.flush()

    remaining = (
        await session.scalars(select(CartItem).where(CartItem.cart_id == cart.cart_id))
    ).all()
    if not remaining:
        cart.restaurant_id = None

    cart.version += 1
    await _invalidate_pending_previews(session, user.user_id)
    await session.commit()

    refreshed = await _get_or_create_cart(session, user.user_id)
    return await _build_cart_out(session, refreshed)


async def clear_user_cart(session: AsyncSession, user: User) -> CartOut:
    cart = await _get_or_create_cart(session, user.user_id)
    await session.execute(delete(CartItem).where(CartItem.cart_id == cart.cart_id))
    cart.restaurant_id = None
    cart.version += 1
    await _invalidate_pending_previews(session, user.user_id)
    await session.commit()

    refreshed = await _get_or_create_cart(session, user.user_id)
    return await _build_cart_out(session, refreshed)
