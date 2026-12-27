from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.schemas.auth import (
    AuthResponse,
    LoginRequest,
    SignupRequest,
    UserProfileOut,
)
from app.services.auth_service import login_user, signup_user

router = APIRouter(prefix="/api/v1/auth", tags=["Auth"])


@router.post(
    "/signup",
    response_model=AuthResponse,
    status_code=status.HTTP_201_CREATED,
)
async def signup(
    payload: SignupRequest,
    db: AsyncSession = Depends(get_db),
) -> AuthResponse:
    user, token = await signup_user(db, payload)
    return AuthResponse(
        user_id=user.user_id,
        token=token,
        profile=UserProfileOut.from_orm_user(user),
    )


@router.post("/login", response_model=AuthResponse)
async def login(
    payload: LoginRequest,
    db: AsyncSession = Depends(get_db),
) -> AuthResponse:
    user, token = await login_user(db, payload)
    return AuthResponse(
        user_id=user.user_id,
        token=token,
        profile=UserProfileOut.from_orm_user(user),
    )
