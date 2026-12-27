from uuid import UUID

from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.exceptions import AppError
from app.core.security import decode_access_token
from app.models.user import User

_bearer_scheme = HTTPBearer(auto_error=False)


async def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_scheme),
    db: AsyncSession = Depends(get_db),
) -> User:
    """Authenticate Bearer JWT and return the scoped User ORM record."""
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise AppError(401, "NOT_AUTHENTICATED", "Missing bearer authentication token.")

    payload = decode_access_token(credentials.credentials)
    try:
        user_uuid = UUID(str(payload["sub"]))
    except ValueError as exc:
        raise AppError(401, "INVALID_TOKEN", "Invalid user identifier in token.") from exc

    user = await db.get(User, user_uuid)
    if user is None:
        raise AppError(401, "USER_NOT_FOUND", "Authenticated user no longer exists.")
    return user


async def get_optional_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_scheme),
    db: AsyncSession = Depends(get_db),
) -> User | None:
    """Authenticate Bearer JWT if provided; return None for anonymous browse."""
    if credentials is None:
        return None
    return await get_current_user(credentials=credentials, db=db)
