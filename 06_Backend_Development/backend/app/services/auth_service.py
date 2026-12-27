from uuid import UUID

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import AppError
from app.core.security import create_access_token, hash_password, verify_password
from app.models.order import OrderPreview
from app.models.user import DeliveryAddress, User
from app.schemas.auth import (
    AddressCreate,
    AddressUpdate,
    EvalTokenRequest,
    LoginRequest,
    SignupRequest,
    UserProfileUpdate,
)

# Configured city-center coordinates for the 6 official cities
CITY_CENTER_COORDINATES: dict[str, tuple[float, float]] = {
    "bengaluru": (12.9716, 77.5946),
    "mumbai": (19.0760, 72.8777),
    "delhi": (28.6139, 77.2090),
    "hyderabad": (17.3850, 78.4867),
    "chennai": (13.0827, 80.2707),
    "pune": (18.5204, 73.8567),
}


def get_city_center_coords(city: str) -> tuple[float, float]:
    """Return configured city-center (lat, lng) for known cities, defaulting to Bengaluru center."""
    return CITY_CENTER_COORDINATES.get(city.strip().lower(), (12.9716, 77.5946))


def _normalize_allergens(allergens: list[str]) -> list[str]:
    return [a.strip().lower() for a in allergens if a and a.strip()]


async def _invalidate_pending_previews(session: AsyncSession, user_id: UUID) -> None:
    await session.execute(
        update(OrderPreview)
        .where(OrderPreview.user_id == user_id, OrderPreview.status == "PENDING")
        .values(status="INVALIDATED")
    )


async def signup_user(session: AsyncSession, data: SignupRequest) -> tuple[User, str]:
    normalized_email = data.email.strip().lower()
    existing = await session.scalar(
        select(User).where(User.email == normalized_email)
    )
    if existing is not None:
        raise AppError(409, "EMAIL_ALREADY_EXISTS", "Email is already registered.")

    budget_paise = (
        int(round(data.budget_inr * 100)) if data.budget_inr is not None else None
    )
    user = User(
        email=normalized_email,
        password_hash=hash_password(data.password),
        full_name=data.full_name,
        diet=data.diet,
        allergens=_normalize_allergens(data.allergens),
        city=data.city.strip(),
        budget_paise=budget_paise,
        is_eval_user=False,
    )
    session.add(user)
    await session.flush()

    lat, lng = get_city_center_coords(user.city)
    default_addr = DeliveryAddress(
        user_id=user.user_id,
        label="Default",
        address_line=f"{user.city} City Center",
        city=user.city,
        lat=lat,
        lng=lng,
        is_default=True,
    )
    session.add(default_addr)
    await session.commit()
    await session.refresh(user)

    token = create_access_token(str(user.user_id), is_eval=False)
    return user, token


async def login_user(session: AsyncSession, data: LoginRequest) -> tuple[User, str]:
    normalized_email = data.email.strip().lower()
    user = await session.scalar(select(User).where(User.email == normalized_email))
    if (
        user is None
        or not user.password_hash
        or not verify_password(data.password, user.password_hash)
    ):
        raise AppError(401, "INVALID_CREDENTIALS", "Invalid email or password.")

    token = create_access_token(str(user.user_id), is_eval=user.is_eval_user)
    return user, token


async def create_eval_user_and_token(
    session: AsyncSession, data: EvalTokenRequest
) -> str:
    budget_paise = int(round(data.budget * 100)) if data.budget is not None else None
    city_clean = data.city.strip()
    user = User(
        email=None,
        password_hash=None,
        full_name="Evaluation User",
        diet=data.diet,
        allergens=_normalize_allergens(data.allergens),
        city=city_clean,
        budget_paise=budget_paise,
        is_eval_user=True,
    )
    session.add(user)
    await session.flush()

    lat, lng = get_city_center_coords(city_clean)
    eval_addr = DeliveryAddress(
        user_id=user.user_id,
        label="Eval Default",
        address_line=f"{city_clean} City Center",
        city=city_clean,
        lat=lat,
        lng=lng,
        is_default=True,
    )
    session.add(eval_addr)
    await session.commit()

    return create_access_token(str(user.user_id), is_eval=True)


async def update_user_profile(
    session: AsyncSession, user: User, data: UserProfileUpdate
) -> User:
    changed_safety_or_budget = False
    if data.full_name is not None:
        user.full_name = data.full_name
    if data.diet is not None:
        user.diet = data.diet
        changed_safety_or_budget = True
    if data.allergens is not None:
        user.allergens = _normalize_allergens(data.allergens)
        changed_safety_or_budget = True
    if data.city is not None:
        user.city = data.city.strip()
        changed_safety_or_budget = True
    if data.budget_inr is not None:
        user.budget_paise = int(round(data.budget_inr * 100))
        changed_safety_or_budget = True

    if changed_safety_or_budget:
        await _invalidate_pending_previews(session, user.user_id)

    await session.commit()
    await session.refresh(user)
    return user


async def list_addresses(session: AsyncSession, user_id: UUID) -> list[DeliveryAddress]:
    rows = await session.scalars(
        select(DeliveryAddress)
        .where(DeliveryAddress.user_id == user_id)
        .order_by(DeliveryAddress.is_default.desc(), DeliveryAddress.created_at.desc())
    )
    return list(rows.all())


async def get_address_owned(
    session: AsyncSession, address_id: UUID, user_id: UUID
) -> DeliveryAddress:
    addr = await session.get(DeliveryAddress, address_id)
    if addr is None:
        raise AppError(404, "ADDRESS_NOT_FOUND", "Delivery address not found.")
    if addr.user_id != user_id:
        raise AppError(
            403, "FORBIDDEN", "You do not have permission to access this address."
        )
    return addr


async def create_address(
    session: AsyncSession, user_id: UUID, data: AddressCreate
) -> DeliveryAddress:
    existing_count = len(await list_addresses(session, user_id))
    should_be_default = data.is_default or existing_count == 0

    if should_be_default:
        await session.execute(
            update(DeliveryAddress)
            .where(DeliveryAddress.user_id == user_id)
            .values(is_default=False)
        )

    addr = DeliveryAddress(
        user_id=user_id,
        label=data.label,
        address_line=data.address_line,
        city=data.city.strip(),
        pincode=data.pincode,
        lat=data.lat,
        lng=data.lng,
        is_default=should_be_default,
    )
    session.add(addr)
    await _invalidate_pending_previews(session, user_id)
    await session.commit()
    await session.refresh(addr)
    return addr


async def update_address(
    session: AsyncSession,
    address_id: UUID,
    user_id: UUID,
    data: AddressUpdate,
) -> DeliveryAddress:
    addr = await get_address_owned(session, address_id, user_id)

    if data.is_default is True:
        await session.execute(
            update(DeliveryAddress)
            .where(
                DeliveryAddress.user_id == user_id,
                DeliveryAddress.address_id != address_id,
            )
            .values(is_default=False)
        )
        addr.is_default = True
    elif data.is_default is False:
        addr.is_default = False

    if data.label is not None:
        addr.label = data.label
    if data.address_line is not None:
        addr.address_line = data.address_line
    if data.city is not None:
        addr.city = data.city.strip()
    if data.pincode is not None:
        addr.pincode = data.pincode
    if data.lat is not None:
        addr.lat = data.lat
    if data.lng is not None:
        addr.lng = data.lng

    await _invalidate_pending_previews(session, user_id)
    await session.commit()
    await session.refresh(addr)
    return addr


async def delete_address(
    session: AsyncSession, address_id: UUID, user_id: UUID
) -> None:
    addr = await get_address_owned(session, address_id, user_id)
    await session.delete(addr)
    await _invalidate_pending_previews(session, user_id)
    await session.commit()
