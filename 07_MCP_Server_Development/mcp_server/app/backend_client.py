from typing import Any

import httpx

from app.config import MCPSettings


class BackendAPIError(Exception):
    """Structured error raised when the Commerce Backend returns an error or is unreachable."""

    def __init__(
        self,
        status_code: int,
        error_code: str,
        message: str,
        details: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.error_code = error_code
        self.message = message
        self.details = details


class BackendClient:
    """Async HTTP adapter delegating all commerce operations to the FastAPI backend."""

    def __init__(
        self,
        settings: MCPSettings,
        client: httpx.AsyncClient | None = None,
    ) -> None:
        self._settings = settings
        self._owns_client = client is None
        self._client = client or httpx.AsyncClient(
            base_url=settings.backend_base_url,
            timeout=settings.backend_timeout_seconds,
        )

    async def close(self) -> None:
        if self._owns_client:
            await self._client.aclose()

    async def check_health(self) -> bool:
        """Return True if the Twiggy Commerce Backend /health endpoint responds 200 OK."""
        try:
            resp = await self._client.get("/health")
            return resp.status_code == 200
        except httpx.RequestError:
            return False

    async def request(
        self,
        method: str,
        path: str,
        *,
        bearer_token: str | None = None,
        params: dict[str, Any] | None = None,
        json_body: dict[str, Any] | None = None,
    ) -> Any:
        headers: dict[str, str] = {"Accept": "application/json"}
        if bearer_token:
            headers["Authorization"] = f"Bearer {bearer_token}"

        try:
            resp = await self._client.request(
                method=method,
                url=path,
                headers=headers,
                params=params,
                json=json_body,
            )
        except httpx.RequestError as exc:
            raise BackendAPIError(
                status_code=503,
                error_code="BACKEND_UNAVAILABLE",
                message="Twiggy Commerce Backend is currently unreachable.",
            ) from exc

        if resp.status_code >= 400:
            try:
                body = resp.json()
            except ValueError:
                body = {}
            raise BackendAPIError(
                status_code=resp.status_code,
                error_code=str(body.get("error_code", "BACKEND_ERROR")),
                message=str(
                    body.get("message")
                    or body.get("detail")
                    or resp.text
                    or "Backend request failed."
                ),
                details=body.get("details"),
            )

        if resp.status_code == 204 or not resp.content:
            return None
        return resp.json()
