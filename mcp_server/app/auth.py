from dataclasses import dataclass
import logging
from uuid import UUID

import jwt
from mcp.server.auth.middleware.auth_context import get_access_token
from mcp.server.auth.provider import AccessToken, TokenVerifier

from app.config import MCPSettings

logger = logging.getLogger("twiggy_mcp")


@dataclass(frozen=True)
class AuthenticatedUserContext:
    """Scoped user identity and bearer token extracted from the MCP request."""

    user_id: str
    bearer_token: str
    is_eval: bool = False


class TwiggyTokenVerifier(TokenVerifier):
    """Verify Twiggy Genie JWT bearer tokens (login & POST /api/eval/token)."""

    def __init__(self, settings: MCPSettings) -> None:
        self._settings = settings

    async def verify_token(self, token: str) -> AccessToken | None:
        if not token:
            return None
        try:
            payload = jwt.decode(
                token,
                self._settings.jwt_secret,
                algorithms=[self._settings.jwt_algorithm],
            )
            sub = payload.get("sub")
            if not sub:
                return None
            user_uuid = str(UUID(str(sub)))
            exp = payload.get("exp")
            return AccessToken(
                token=token,
                client_id=user_uuid,
                subject=user_uuid,
                scopes=["mcp:tools"],
                expires_at=int(exp) if exp is not None else None,
                claims={"is_eval": bool(payload.get("is_eval", False))},
            )
        except (jwt.PyJWTError, ValueError):
            logger.warning("Rejected invalid or expired MCP bearer token.")
            return None


def get_authenticated_user_context() -> AuthenticatedUserContext:
    """Retrieve the authenticated user and bearer token for the active MCP request."""
    access_token = get_access_token()
    if access_token is None or not access_token.subject:
        raise PermissionError("Unauthenticated MCP request: missing user context.")
    claims = access_token.claims or {}
    return AuthenticatedUserContext(
        user_id=access_token.subject,
        bearer_token=access_token.token,
        is_eval=bool(claims.get("is_eval", False)),
    )
