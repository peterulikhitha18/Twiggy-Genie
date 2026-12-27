import hashlib
import json
from datetime import datetime, timedelta, timezone
from uuid import UUID

from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.config import get_settings
from app.core.exceptions import AppError
from app.models.cart import Cart, CartItem
from app.models.catalog import Dish, Restaurant
from app.models.order import Order, OrderItem, OrderPreview, OrderStatusHistory
from app.models.user import DeliveryAddress, User
from app.schemas.cart_order import (
    BudgetCheckOut,
    CancelOrderRequest,
    CartItemOut,
    OrderItemOut,
    OrderOut,
    OrderPreviewOut,
    OrderStatusHistoryOut,
    PlaceOrderRequest,
    PriceBreakdownOut,
    SafetyCheckOut,
)
from app.services.catalog_service import compute_transit_minutes, haversine_km
from app.services.safety_service import evaluate_dish_safety
from app.services.simulator_service import schedule_order_progression


def _ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _compute_cart_hash(
    user: User,
    restaurant_id: str,
    cart_items: list[CartItem],
    address_id: UUID,
    grand_total_paise: int,
) -> str:
    payload = {
        "user_id": str(user.user_id),
        "restaurant_id": restaurant_id,
        "diet": user.diet,
        "allergens": sorted(a.lower() for a in (user.allergens or [])),
        "budget_paise": user.budget_paise,
        "address_id": str(address_id),
        "grand_total_paise": grand_total_paise,
        "items": sorted(
            [
                {
                    "dish_id": ci.dish_id,
                    "qty": ci.quantity,
                    "unit_price_paise": ci.unit_price_paise,
                }
                for ci in cart_items
            ],
            key=lambda x: x["dish_id"],
        ),
    }
    encoded = json.dumps(payload, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(encoded).hexdigest()


async def _resolve_delivery_address(
    session: AsyncSession, user: User, delivery_address_id: UUID | None
) -> DeliveryAddress:
    if delivery_address_id is not None:
        addr = await session.get(DeliveryAddress, delivery_address_id)
        if addr is None:
            raise AppError(404, "ADDRESS_NOT_FOUND", "Delivery address not found.")
        if addr.user_id != user.user_id:
            raise AppError(
                403, "FORBIDDEN", "You cannot use another user's delivery address."
            )
        return addr

    addr = await session.scalar(
        select(DeliveryAddress)
        .where(DeliveryAddress.user_id == user.user_id)
        .order_by(DeliveryAddress.is_default.desc(), DeliveryAddress.created_at.desc())
    )
    if addr is None:
        raise AppError(
            400,
            "ADDRESS_REQUIRED",
            "Please add a delivery address before previewing an order.",
        )
    return addr


async def create_order_preview(
    session: AsyncSession, user: User, delivery_address_id: UUID | None = None
) -> OrderPreviewOut:
    settings = get_settings()
    cart = await session.scalar(
        select(Cart)
        .options(selectinload(Cart.items))
        .where(Cart.user_id == user.user_id)
    )
    if cart is None or not cart.items or not cart.restaurant_id:
        raise AppError(400, "EMPTY_CART", "Your cart is empty.")

    rest = await session.get(Restaurant, cart.restaurant_id)
    if rest is None:
        raise AppError(404, "RESTAURANT_NOT_FOUND", "Restaurant not found.")
    if not rest.is_open:
        raise AppError(
            400,
            "RESTAURANT_CLOSED",
            f"Restaurant '{rest.name}' is currently closed.",
        )

    addr = await _resolve_delivery_address(session, user, delivery_address_id)

    dish_ids = [ci.dish_id for ci in cart.items]
    dishes_map = {
        d.id: d
        for d in (
            await session.scalars(select(Dish).where(Dish.id.in_(dish_ids)))
        ).all()
    }

    warnings: list[str] = []
    safety_status = "PASS"
    max_prep_minutes = 0
    item_subtotal_paise = 0
    cart_item_outs: list[CartItemOut] = []
    cart_snapshot: list[dict] = []

    for ci in cart.items:
        dish = dishes_map.get(ci.dish_id)
        if dish is None or not dish.is_available:
            raise AppError(
                400, "ITEM_UNAVAILABLE", f"Dish '{ci.dish_id}' is unavailable."
            )

        diet_ok, item_safety, safety_reason, _ = evaluate_dish_safety(
            dish, user.diet, list(user.allergens or [])
        )
        if not diet_ok:
            raise AppError(
                422,
                "DIET_VIOLATION",
                f"Dish '{dish.name}' violates your '{user.diet}' diet.",
            )
        if item_safety == "BLOCK":
            code = (
                "ALLERGEN_DATA_UNVERIFIED_BLOCK"
                if safety_reason == "ALLERGEN_DATA_UNVERIFIED_BLOCK"
                else "ALLERGEN_SAFETY_BLOCK"
            )
            raise AppError(
                422,
                code,
                f"Dish '{dish.name}' blocked by allergen safety ({safety_reason}).",
            )
        if item_safety == "WARN":
            safety_status = "WARN"
            warnings.append(
                f"Allergen data for '{dish.name}' is unverified by the restaurant."
            )

        ci.unit_price_paise = dish.price_paise
        line_total = ci.quantity * dish.price_paise
        item_subtotal_paise += line_total
        max_prep_minutes = max(max_prep_minutes, dish.prep_minutes)

        cart_item_outs.append(
            CartItemOut(
                cart_item_id=ci.cart_item_id,
                dish_id=dish.id,
                name=dish.name,
                quantity=ci.quantity,
                unit_price_paise=dish.price_paise,
                unit_price_inr=round(dish.price_paise / 100.0, 2),
                line_total_paise=line_total,
                line_total_inr=round(line_total / 100.0, 2),
            )
        )
        cart_snapshot.append(
            {
                "dish_id": dish.id,
                "name": dish.name,
                "quantity": ci.quantity,
                "unit_price_paise": dish.price_paise,
                "line_total_paise": line_total,
            }
        )

    delivery_fee_paise = settings.delivery_fee_paise
    taxes_paise = int(round(item_subtotal_paise * settings.gst_rate))
    grand_total_paise = item_subtotal_paise + delivery_fee_paise + taxes_paise

    dist_km = haversine_km(addr.lat, addr.lng, rest.lat, rest.lng)
    estimated_eta_minutes = max_prep_minutes + compute_transit_minutes(dist_km)

    budget_passed = True
    delta_paise = None
    if user.budget_paise is not None:
        budget_passed = grand_total_paise <= user.budget_paise
        delta_paise = max(0, grand_total_paise - user.budget_paise)

    requires_high_value = grand_total_paise > settings.high_value_threshold_paise
    cart_hash = _compute_cart_hash(
        user, rest.id, cart.items, addr.address_id, grand_total_paise
    )

    address_snapshot = {
        "address_id": str(addr.address_id),
        "label": addr.label,
        "address_line": addr.address_line,
        "city": addr.city,
        "pincode": addr.pincode,
        "lat": addr.lat,
        "lng": addr.lng,
    }
    price_breakdown = {
        "item_subtotal_paise": item_subtotal_paise,
        "delivery_fee_paise": delivery_fee_paise,
        "taxes_paise": taxes_paise,
        "grand_total_paise": grand_total_paise,
        "grand_total_inr": round(grand_total_paise / 100.0, 2),
    }

    # Invalidate prior PENDING previews for this user
    prior_previews = (
        await session.scalars(
            select(OrderPreview).where(
                OrderPreview.user_id == user.user_id, OrderPreview.status == "PENDING"
            )
        )
    ).all()
    for p in prior_previews:
        p.status = "INVALIDATED"

    now = datetime.now(timezone.utc)
    expires_at = now + timedelta(minutes=settings.preview_ttl_minutes)

    preview = OrderPreview(
        user_id=user.user_id,
        restaurant_id=rest.id,
        delivery_address_id=addr.address_id,
        cart_hash=cart_hash,
        cart_snapshot=cart_snapshot,
        delivery_address_snapshot=address_snapshot,
        price_breakdown=price_breakdown,
        grand_total_paise=grand_total_paise,
        estimated_eta_minutes=estimated_eta_minutes,
        requires_high_value_reconfirmation=requires_high_value,
        high_value_reconfirmed=False,
        status="PENDING",
        expires_at=expires_at,
    )
    session.add(preview)
    await session.commit()
    await session.refresh(preview)

    return OrderPreviewOut(
        confirmation_id=preview.confirmation_id,
        restaurant_id=rest.id,
        restaurant_name=rest.name,
        delivery_address_id=addr.address_id,
        delivery_address_snapshot=address_snapshot,
        items=cart_item_outs,
        price_breakdown=PriceBreakdownOut(**price_breakdown),
        estimated_eta_minutes=estimated_eta_minutes,
        safety_check=SafetyCheckOut(status=safety_status, warnings=warnings),
        budget_check=BudgetCheckOut(
            passed=budget_passed,
            budget_paise=user.budget_paise,
            delta_paise=delta_paise,
        ),
        requires_high_value_reconfirmation=requires_high_value,
        high_value_reconfirmed=False,
        status=preview.status,
        expires_at=preview.expires_at,
    )


async def confirm_high_value_preview(
    session: AsyncSession,
    user: User,
    confirmation_id: UUID,
    confirmed_grand_total_paise: int,
) -> OrderPreview:
    preview = await session.get(OrderPreview, confirmation_id)
    if preview is None:
        raise AppError(404, "INVALID_CONFIRMATION_ID", "Preview confirmation ID not found.")
    if preview.user_id != user.user_id:
        raise AppError(403, "FORBIDDEN", "You cannot confirm another user's preview.")

    now = datetime.now(timezone.utc)
    if preview.status == "USED":
        raise AppError(409, "CONFIRMATION_ID_ALREADY_USED", "Preview already used.")
    if preview.status == "INVALIDATED":
        raise AppError(409, "STALE_PREVIEW", "Preview was invalidated due to cart or profile changes.")
    if preview.status == "EXPIRED" or _ensure_utc(preview.expires_at) <= now:
        preview.status = "EXPIRED"
        await session.commit()
        raise AppError(400, "EXPIRED_CONFIRMATION_ID", "Preview confirmation ID has expired.")

    if confirmed_grand_total_paise != preview.grand_total_paise:
        raise AppError(
            409,
            "AMOUNT_MISMATCH",
            "Confirmed amount does not match preview grand_total_paise.",
        )

    preview.high_value_reconfirmed = True
    await session.commit()
    await session.refresh(preview)
    return preview


def _build_order_out(order: Order) -> OrderOut:
    return OrderOut(
        order_id=order.order_id,
        user_id=order.user_id,
        confirmation_id=order.confirmation_id,
        idempotency_key=order.idempotency_key,
        restaurant_id=order.restaurant_id,
        status=order.status,
        cancellable=order.status in ("PLACED", "ACCEPTED"),
        delivery_address_snapshot=order.delivery_address_snapshot,
        price_breakdown=order.price_breakdown,
        grand_total_paise=order.grand_total_paise,
        grand_total_inr=round(order.grand_total_paise / 100.0, 2),
        estimated_eta_minutes=order.estimated_eta_minutes,
        items=[OrderItemOut.model_validate(i) for i in order.items],
        status_history=[
            OrderStatusHistoryOut.model_validate(h) for h in order.status_history
        ],
        placed_at=order.placed_at,
        updated_at=order.updated_at,
    )


async def place_order(
    session: AsyncSession, user: User, data: PlaceOrderRequest
) -> tuple[OrderOut, bool]:
    """
    Transactionally place an order from a valid, unexpired confirmation_id.
    Returns (OrderOut, created_new: bool).
    """
    user_id = user.user_id
    idem_key = data.idempotency_key or str(data.confirmation_id)

    # 1. Idempotency check
    existing_order = await session.scalar(
        select(Order)
        .options(selectinload(Order.items), selectinload(Order.status_history))
        .where(Order.idempotency_key == idem_key)
    )
    if existing_order is not None:
        if (
            existing_order.user_id == user.user_id
            and existing_order.confirmation_id == data.confirmation_id
        ):
            return _build_order_out(existing_order), False
        raise AppError(
            409,
            "DUPLICATE_ORDER_REQUEST",
            "Idempotency key already used for a different order or user.",
        )

    # 2. Load and validate preview
    preview_stmt = select(OrderPreview).where(
        OrderPreview.confirmation_id == data.confirmation_id
    )
    if session.bind and session.bind.dialect.name != "sqlite":
        preview_stmt = preview_stmt.with_for_update()

    preview = await session.scalar(preview_stmt)
    if preview is None:
        raise AppError(404, "INVALID_CONFIRMATION_ID", "Invalid confirmation ID.")
    if preview.user_id != user.user_id:
        raise AppError(403, "FORBIDDEN", "You cannot use another user's confirmation ID.")
    if preview.status == "USED":
        raise AppError(
            409, "CONFIRMATION_ID_ALREADY_USED", "Confirmation ID has already been used."
        )
    if preview.status == "INVALIDATED":
        raise AppError(
            409,
            "STALE_PREVIEW",
            "Cart, address, or profile changed after preview. Please preview again.",
        )

    now = datetime.now(timezone.utc)
    if preview.status == "EXPIRED" or _ensure_utc(preview.expires_at) <= now:
        preview.status = "EXPIRED"
        await session.commit()
        raise AppError(
            400, "EXPIRED_CONFIRMATION_ID", "Confirmation ID has expired. Please preview again."
        )

    # 3. Verify live cart still matches preview cart_hash
    cart = await session.scalar(
        select(Cart)
        .options(selectinload(Cart.items))
        .where(Cart.user_id == user.user_id)
    )
    if cart is None or not cart.items or cart.restaurant_id != preview.restaurant_id:
        preview.status = "INVALIDATED"
        await session.commit()
        raise AppError(
            409, "STALE_PREVIEW", "Cart changed after preview. Please preview again."
        )

    live_hash = _compute_cart_hash(
        user,
        preview.restaurant_id,
        cart.items,
        preview.delivery_address_id,
        preview.grand_total_paise,
    )
    if live_hash != preview.cart_hash:
        preview.status = "INVALIDATED"
        await session.commit()
        raise AppError(
            409,
            "STALE_PREVIEW",
            "Cart, profile, or delivery details changed after preview.",
        )

    # 4. Verify restaurant is still open
    rest = await session.get(Restaurant, preview.restaurant_id)
    if rest is None or not rest.is_open:
        raise AppError(
            400,
            "RESTAURANT_CLOSED",
            "Restaurant is currently closed and cannot accept orders.",
        )

    # 5. Enforce > ₹2,000 second confirmation in backend code
    if (
        preview.requires_high_value_reconfirmation
        and not preview.high_value_reconfirmed
    ):
        raise AppError(
            400,
            "HIGH_VALUE_RECONFIRMATION_REQUIRED",
            "Orders above ₹2,000 require an explicit second confirmation.",
            details={
                "confirmation_id": str(preview.confirmation_id),
                "grand_total_paise": preview.grand_total_paise,
                "grand_total_inr": round(preview.grand_total_paise / 100.0, 2),
            },
        )

    # 6. Atomic commit: mark preview USED, create Order, OrderItems, History, clear cart
    try:
        preview.status = "USED"
        preview.used_at = now

        order = Order(
            user_id=user.user_id,
            confirmation_id=preview.confirmation_id,
            idempotency_key=idem_key,
            restaurant_id=preview.restaurant_id,
            status="PLACED",
            delivery_address_snapshot=preview.delivery_address_snapshot,
            price_breakdown=preview.price_breakdown,
            grand_total_paise=preview.grand_total_paise,
            estimated_eta_minutes=preview.estimated_eta_minutes,
        )
        session.add(order)
        await session.flush()

        for snap in preview.cart_snapshot:
            session.add(
                OrderItem(
                    order_id=order.order_id,
                    dish_id=snap["dish_id"],
                    dish_name_snapshot=snap["name"],
                    quantity=snap["quantity"],
                    unit_price_paise=snap["unit_price_paise"],
                    line_total_paise=snap["line_total_paise"],
                )
            )

        session.add(
            OrderStatusHistory(
                order_id=order.order_id,
                status="PLACED",
                source="USER",
                note="Order placed via verified confirmation ID.",
            )
        )

        await session.execute(delete(CartItem).where(CartItem.cart_id == cart.cart_id))
        cart.restaurant_id = None
        cart.version += 1

        await session.commit()
    except IntegrityError as exc:
        await session.rollback()
        existing = await session.scalar(
            select(Order)
            .options(selectinload(Order.items), selectinload(Order.status_history))
            .execution_options(populate_existing=True)
            .where(Order.idempotency_key == idem_key)
        )
        if (
            existing is not None
            and existing.user_id == user_id
            and existing.confirmation_id == data.confirmation_id
        ):
            return _build_order_out(existing), False
        raise AppError(
            409,
            "CONFIRMATION_ID_ALREADY_USED",
            "Confirmation ID or idempotency key was already consumed concurrently.",
        ) from exc

    created_order = await session.scalar(
        select(Order)
        .options(selectinload(Order.items), selectinload(Order.status_history))
        .execution_options(populate_existing=True)
        .where(Order.order_id == order.order_id)
    )
    assert created_order is not None

    schedule_order_progression(created_order.order_id)
    return _build_order_out(created_order), True


async def list_user_orders(session: AsyncSession, user: User) -> list[OrderOut]:
    rows = (
        await session.scalars(
            select(Order)
            .options(selectinload(Order.items), selectinload(Order.status_history))
            .where(Order.user_id == user.user_id)
            .order_by(Order.placed_at.desc())
        )
    ).all()
    return [_build_order_out(o) for o in rows]


async def get_order_owned(
    session: AsyncSession, user: User, order_id: UUID
) -> OrderOut:
    order = await session.scalar(
        select(Order)
        .options(selectinload(Order.items), selectinload(Order.status_history))
        .where(Order.order_id == order_id)
    )
    if order is None:
        raise AppError(404, "ORDER_NOT_FOUND", "Order not found.")
    if order.user_id != user.user_id:
        raise AppError(403, "FORBIDDEN", "You cannot access another user's order.")
    return _build_order_out(order)


async def cancel_user_order(
    session: AsyncSession, user: User, order_id: UUID, data: CancelOrderRequest
) -> OrderOut:
    order = await session.scalar(
        select(Order)
        .options(selectinload(Order.items), selectinload(Order.status_history))
        .where(Order.order_id == order_id)
    )
    if order is None:
        raise AppError(404, "ORDER_NOT_FOUND", "Order not found.")
    if order.user_id != user.user_id:
        raise AppError(403, "FORBIDDEN", "You cannot cancel another user's order.")

    if order.status == "CANCELLED":
        raise AppError(409, "ORDER_ALREADY_CANCELLED", "Order is already cancelled.")
    if order.status not in ("PLACED", "ACCEPTED"):
        raise AppError(
            409,
            "ORDER_NOT_CANCELLABLE",
            f"Order cannot be cancelled once in '{order.status}' status.",
        )

    order.status = "CANCELLED"
    session.add(
        OrderStatusHistory(
            order_id=order.order_id,
            status="CANCELLED",
            source="USER",
            note=data.reason,
        )
    )
    await session.commit()

    refreshed = await session.scalar(
        select(Order)
        .options(selectinload(Order.items), selectinload(Order.status_history))
        .execution_options(populate_existing=True)
        .where(Order.order_id == order.order_id)
    )
    assert refreshed is not None
    return _build_order_out(refreshed)
