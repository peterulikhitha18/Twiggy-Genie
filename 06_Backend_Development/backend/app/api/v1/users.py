from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.user import User
from app.schemas.auth import UserProfileOut, UserProfileUpdate
from app.services.auth_service import update_user_profile

router = APIRouter(prefix="/api/v1/users", tags=["Users"])


@router.get("/me", response_model=UserProfileOut)
async def get_me(current_user: User = Depends(get_current_user)) -> UserProfileOut:
    return UserProfileOut.from_orm_user(current_user)


@router.patch("/me", response_model=UserProfileOut)
async def patch_me(
    payload: UserProfileUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> UserProfileOut:
    updated = await update_user_profile(db, current_user, payload)
    return UserProfileOut.from_orm_user(updated)
