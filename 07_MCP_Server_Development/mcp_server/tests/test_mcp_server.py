from datetime import datetime, timedelta, timezone
import json
import uuid

import httpx
import jwt
import pytest
from starlette.testclient import TestClient

from app.auth import TwiggyTokenVerifier
from app.backend_client import BackendClient
from app.config import MCPSettings
from app.main import create_app


def _make_jwt(
    secret: str,
    *,
    sub: str | None = None,
    exp_delta: timedelta = timedelta(hours=1),
    is_eval: bool = True,
) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": sub or str(uuid.uuid4()),
        "is_eval": is_eval,
        "iat": int(now.timestamp()),
        "exp": int((now + exp_delta).timestamp()),
    }
    return jwt.encode(payload, secret, algorithm="HS256")


def _test_settings() -> MCPSettings:
    return MCPSettings(
        app_env="test",
        jwt_secret="test-secret-key-at-least-32-bytes-long-1234",
        backend_base_url="http://backend.local",
        public_base_url="http://127.0.0.1:8001",
        allowed_hosts="127.0.0.1:*,localhost:*,testserver",
        allowed_origins="http://localhost:3000,http://127.0.0.1:3000",
    )


def test_production_settings_reject_placeholder_secret():
    with pytest.raises(ValueError, match="Production JWT_SECRET"):
        MCPSettings(
            app_env="production",
            jwt_secret="dev-only-insecure-secret-do-not-use-in-prod-32bytes",
        )

    valid = MCPSettings(
        app_env="production",
        jwt_secret="prod-9f8e7d6c5b4a3210-very-strong-random-key",
    )
    assert valid.app_env == "production"


def test_production_public_base_url_host_validation_preserved():
    cfg = MCPSettings(
        app_env="production",
        jwt_secret="prod-9f8e7d6c5b4a3210-very-strong-random-key",
        public_base_url="https://twiggy-genie-mcp-iw2o.onrender.com",
        allowed_hosts="127.0.0.1:*,localhost:*,[::1]:*",
    )
    hosts = cfg.allowed_hosts.split(",")
    assert "twiggy-genie-mcp-iw2o.onrender.com" in hosts
    assert "twiggy-genie-mcp-iw2o.onrender.com:*" in hosts
    assert "evil.example.com" not in hosts


@pytest.mark.asyncio
async def test_token_verifier_valid_expired_and_invalid():
    settings = _test_settings()
    verifier = TwiggyTokenVerifier(settings)

    uid = str(uuid.uuid4())
    valid_token = _make_jwt(settings.jwt_secret, sub=uid, is_eval=True)
    access = await verifier.verify_token(valid_token)
    assert access is not None
    assert access.subject == uid
    assert access.client_id == uid
    assert access.claims == {"is_eval": True}

    expired_token = _make_jwt(
        settings.jwt_secret, sub=uid, exp_delta=timedelta(minutes=-5)
    )
    assert await verifier.verify_token(expired_token) is None

    bad_sig = _make_jwt("wrong-secret-key-at-least-32-bytes-long", sub=uid)
    assert await verifier.verify_token(bad_sig) is None

    non_uuid_sub = _make_jwt(settings.jwt_secret, sub="not-a-uuid")
    assert await verifier.verify_token(non_uuid_sub) is None


def test_health_and_ready_endpoints():
    settings = _test_settings()

    def ok_transport(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/health":
            return httpx.Response(200, json={"status": "ok"})
        return httpx.Response(404)

    backend_ok = BackendClient(
        settings,
        client=httpx.AsyncClient(
            base_url=settings.backend_base_url,
            transport=httpx.MockTransport(ok_transport),
        ),
    )
    app = create_app(settings=settings, backend_client=backend_ok)
    with TestClient(app) as client:
        h = client.get("/health")
        assert h.status_code == 200
        assert h.json()["status"] == "ok"
        assert h.json()["transport"] == "streamable-http"
        assert h.json()["mcp_path"] == "/mcp"

        r = client.get("/ready")
        assert r.status_code == 200
        assert r.json() == {"status": "ready", "backend_reachable": True}

    def down_transport(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("connection refused", request=request)

    backend_down = BackendClient(
        settings,
        client=httpx.AsyncClient(
            base_url=settings.backend_base_url,
            transport=httpx.MockTransport(down_transport),
        ),
    )
    app_down = create_app(settings=settings, backend_client=backend_down)
    with TestClient(app_down) as client_down:
        r_down = client_down.get("/ready")
        assert r_down.status_code == 503
        assert r_down.json() == {"status": "unavailable", "backend_reachable": False}


def test_mcp_endpoint_rejects_unauthenticated_and_invalid_tokens():
    settings = _test_settings()
    app = create_app(settings=settings)
    init_body = {
        "jsonrpc": "2.0",
        "id": 1,
        "method": "initialize",
        "params": {
            "protocolVersion": "2025-03-26",
            "capabilities": {},
            "clientInfo": {"name": "pytest-client", "version": "1.0.0"},
        },
    }
    with TestClient(app) as client:
        assert client.post("/mcp", json=init_body).status_code == 401
        assert client.get("/mcp").status_code == 401
        assert client.delete("/mcp").status_code == 401

        bad_headers = {"Authorization": "Bearer invalid.jwt.token"}
        assert client.post("/mcp", json=init_body, headers=bad_headers).status_code == 401


def test_mcp_streamable_http_initialize_tools_list_get_and_delete():
    settings = _test_settings()
    app = create_app(settings=settings)
    token = _make_jwt(settings.jwt_secret, is_eval=True)

    headers = {
        "Authorization": f"Bearer {token}",
        "Accept": "application/json, text/event-stream",
        "Content-Type": "application/json",
    }
    init_body = {
        "jsonrpc": "2.0",
        "id": 1,
        "method": "initialize",
        "params": {
            "protocolVersion": "2025-03-26",
            "capabilities": {},
            "clientInfo": {"name": "pytest-client", "version": "1.0.0"},
        },
    }

    with TestClient(app) as client:
        # 1. POST /mcp (initialize)
        resp = client.post("/mcp", json=init_body, headers=headers)
        assert resp.status_code == 200
        session_id = resp.headers.get("mcp-session-id")
        assert session_id

        # Parse JSON or SSE response
        content_type = resp.headers.get("content-type", "")
        if "text/event-stream" in content_type:
            data_lines = [
                line[6:]
                for line in resp.text.splitlines()
                if line.startswith("data: ")
            ]
            init_payload = json.loads(data_lines[-1])
        else:
            init_payload = resp.json()
        assert init_payload["result"]["serverInfo"]["name"] == settings.mcp_server_name

        # 2. POST /mcp (notifications/initialized + tools/list)
        session_headers = {**headers, "Mcp-Session-Id": session_id}
        notif = client.post(
            "/mcp",
            json={"jsonrpc": "2.0", "method": "notifications/initialized"},
            headers=session_headers,
        )
        assert notif.status_code in (200, 202)

        tools_resp = client.post(
            "/mcp",
            json={"jsonrpc": "2.0", "id": 2, "method": "tools/list", "params": {}},
            headers=session_headers,
        )
        assert tools_resp.status_code == 200

        # 3. GET /mcp without session returns 400 (routed to Streamable HTTP handler, not 404/405)
        get_no_sess = client.get(
            "/mcp",
            headers={"Authorization": f"Bearer {token}", "Accept": "text/event-stream"},
        )
        assert get_no_sess.status_code == 400

        # 4. DELETE /mcp terminates the active session
        del_resp = client.delete(
            "/mcp",
            headers={
                "Authorization": f"Bearer {token}",
                "Mcp-Session-Id": session_id,
            },
        )
        assert del_resp.status_code in (200, 204)
