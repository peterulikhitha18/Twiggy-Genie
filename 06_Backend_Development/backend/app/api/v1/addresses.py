from uuid import UUID

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.user import User
from app.schemas.auth import AddressCreate, AddressOut, AddressUpdate
from app.services.auth_service import (
    create_address,
    delete_address,
    get_address_owned,
    list_addresses,
    update_address,
)

router = APIRouter(prefix="/api/v1/addresses", tags=["Addresses"])


@router.get("", response_model=list[AddressOut])
async def get_addresses(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[AddressOut]:
    rows = await list_addresses(db, current_user.user_id)
    return [AddressOut.model_validate(r) for r in rows]


@router.post("", response_model=AddressOut, status_code=status.HTTP_201_CREATED)
async def post_address(
    payload: AddressCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> AddressOut:
    addr = await create_address(db, current_user.user_id, payload)
    return AddressOut.model_validate(addr)


@router.get("/{address_id}", response_model=AddressOut)
async def get_address_detail(
    address_id: UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> AddressOut:
    addr = await get_address_owned(db, address_id, current_user.user_id)
    return AddressOut.model_validate(addr)


@router.patch("/{address_id}", response_model=AddressOut)
async def patch_address(
    address_id: UUID,
    payload: AddressUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> AddressOut:
    addr = await update_address(db, address_id, current_user.user_id, payload)
    return AddressOut.model_validate(addr)


@router.delete("/{address_id}", status_code=status.HTTP_204_NO_CONTENT)
async def remove_address(
    address_id: UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Response:
    await delete_address(db, address_id, current_user.user_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
