from contextlib import asynccontextmanager
import time
from typing import AsyncIterator
import uuid

from mcp.server.transport_security import TransportSecuritySettings
from starlette.applications import Starlette
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.middleware.cors import CORSMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse
from starlette.routing import Mount, Route

from app.backend_client import BackendClient
from app.config import MCPSettings, get_mcp_settings
from app.logging_config import configure_logging
from app.server import create_mcp_server


def create_app(
    settings: MCPSettings | None = None,
    backend_client: BackendClient | None = None,
) -> Starlette:
    """Build the Starlette ASGI app hosting Streamable HTTP at /mcp and health endpoints."""
    cfg = settings or get_mcp_settings()
    logger = configure_logging(cfg.log_level)
    client = backend_client or BackendClient(cfg)

    mcp_server = create_mcp_server(cfg, backend_client=client)

    allowed_hosts = [h for h in cfg.allowed_hosts.split(",") if h]
    allowed_origins = [o for o in cfg.allowed_origins.split(",") if o]
    transport_security = TransportSecuritySettings(
        enable_dns_rebinding_protection=bool(allowed_hosts),
        allowed_hosts=allowed_hosts,
        allowed_origins=allowed_origins,
    )

    mcp_asgi_app = mcp_server.streamable_http_app(
        streamable_http_path=cfg.mcp_path,
        stateless_http=cfg.stateless_http,
        transport_security=transport_security,
        host=cfg.mcp_host,
    )

    async def health(request: Request) -> JSONResponse:
        return JSONResponse(
            status_code=200,
            content={
                "status": "ok",
                "service": "twiggy-mcp-server",
                "transport": "streamable-http",
                "mcp_path": cfg.mcp_path,
            },
        )

    async def ready(request: Request) -> JSONResponse:
        backend_ok = await client.check_health()
        status_code = 200 if backend_ok else 503
        return JSONResponse(
            status_code=status_code,
            content={
                "status": "ready" if backend_ok else "unavailable",
                "backend_reachable": backend_ok,
            },
        )

    @asynccontextmanager
    async def lifespan(app: Starlette) -> AsyncIterator[None]:
        logger.info("Starting Twiggy MCP Server (path=%s)", cfg.mcp_path)
        async with mcp_asgi_app.router.lifespan_context(mcp_asgi_app):
            try:
                yield
            finally:
                await client.close()
                logger.info("Stopped Twiggy MCP Server")

    app = Starlette(
        debug=cfg.app_env == "development",
        routes=[
            Route("/health", endpoint=health, methods=["GET"]),
            Route("/ready", endpoint=ready, methods=["GET"]),
            Mount("/", app=mcp_asgi_app),
        ],
        lifespan=lifespan,
    )
    app.state.settings = cfg
    app.state.backend_client = client
    app.state.mcp_server = mcp_server

    async def structured_request_logging(request: Request, call_next):
        request_id = request.headers.get("X-Request-ID") or str(uuid.uuid4())
        start = time.perf_counter()
        try:
            response = await call_next(request)
        except Exception:
            duration_ms = round((time.perf_counter() - start) * 1000, 2)
            logger.exception(
                "Unhandled MCP server error",
                extra={
                    "request_id": request_id,
                    "method": request.method,
                    "path": request.url.path,
                    "status_code": 500,
                    "duration_ms": duration_ms,
                },
            )
            return JSONResponse(
                status_code=500,
                content={
                    "error_code": "INTERNAL_SERVER_ERROR",
                    "message": "An unexpected error occurred in the MCP server.",
                    "request_id": request_id,
                },
            )

        duration_ms = round((time.perf_counter() - start) * 1000, 2)
        user_id = None
        if "user" in request.scope and getattr(request.user, "is_authenticated", False):
            user_id = getattr(request.user, "display_name", None)
        logger.info(
            "MCP HTTP request completed",
            extra={
                "request_id": request_id,
                "method": request.method,
                "path": request.url.path,
                "status_code": response.status_code,
                "user_id": user_id,
                "duration_ms": duration_ms,
            },
        )
        response.headers["X-Request-ID"] = request_id
        return response

    app.add_middleware(BaseHTTPMiddleware, dispatch=structured_request_logging)

    app.add_middleware(
        CORSMiddleware,
        allow_origins=allowed_origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
        allow_headers=["*"],
        expose_headers=["Mcp-Session-Id", "X-Request-ID"],
    )

    return app


app = create_app()
