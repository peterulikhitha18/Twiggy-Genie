from datetime import timedelta

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.database import create_engine_from_url, get_db
from app.core.security import create_access_token
from app.main import app
from app.models import Base


@pytest_asyncio.fixture
async def client(tmp_path):
    db_file = tmp_path / "test_auth.db"
    engine = create_engine_from_url(f"sqlite+aiosqlite:///{db_file}")

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    session_factory = async_sessionmaker(
        engine, class_=AsyncSession, expire_on_commit=False
    )

    async def override_get_db():
        async with session_factory() as session:
            yield session

    app.dependency_overrides[get_db] = override_get_db
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac

    app.dependency_overrides.clear()
    await engine.dispose()


@pytest.mark.asyncio
async def test_signup_login_and_duplicate_or_bad_password(client: AsyncClient):
    # 1. Signup
    resp = await client.post(
        "/api/v1/auth/signup",
        json={
            "email": "Asha@Example.com",
            "password": "StrongPassword123!",
            "full_name": "Asha Rao",
            "diet": "jain",
            "allergens": ["Gluten"],
            "city": "Mumbai",
            "budget_inr": 500,
        },
    )
    assert resp.status_code == 201
    data = resp.json()
    assert "token" in data
    assert "password" not in data["profile"]
    assert "password_hash" not in data["profile"]
    assert data["profile"]["email"] == "asha@example.com"
    assert data["profile"]["diet"] == "jain"
    assert data["profile"]["allergens"] == ["gluten"]
    assert data["profile"]["budget_paise"] == 50000

    # 2. Duplicate email rejected
    dup = await client.post(
        "/api/v1/auth/signup",
        json={
            "email": "asha@example.com",
            "password": "AnotherPassword123!",
        },
    )
    assert dup.status_code == 409
    assert dup.json()["error_code"] == "EMAIL_ALREADY_EXISTS"

    # 3. Login success
    login_ok = await client.post(
        "/api/v1/auth/login",
        json={"email": "asha@example.com", "password": "StrongPassword123!"},
    )
    assert login_ok.status_code == 200
    assert "token" in login_ok.json()

    # 4. Invalid password rejected
    login_bad = await client.post(
        "/api/v1/auth/login",
        json={"email": "asha@example.com", "password": "WrongPassword"},
    )
    assert login_bad.status_code == 401
    assert login_bad.json()["error_code"] == "INVALID_CREDENTIALS"


@pytest.mark.asyncio
async def test_missing_invalid_and_expired_jwt(client: AsyncClient):
    # Missing auth -> 401
    no_auth = await client.get("/api/v1/users/me")
    assert no_auth.status_code == 401

    # Invalid JWT -> 401
    bad_auth = await client.get(
        "/api/v1/users/me", headers={"Authorization": "Bearer not-a-real-jwt"}
    )
    assert bad_auth.status_code == 401

    # Expired JWT -> 401
    expired_token = create_access_token(
        "00000000-0000-0000-0000-000000000001",
        expires_delta=timedelta(minutes=-5),
    )
    exp_auth = await client.get(
        "/api/v1/users/me", headers={"Authorization": f"Bearer {expired_token}"}
    )
    assert exp_auth.status_code == 401
    assert exp_auth.json()["error_code"] == "TOKEN_EXPIRED"


@pytest.mark.asyncio
async def test_profile_update_and_address_isolation(client: AsyncClient):
    # User A signup
    res_a = await client.post(
        "/api/v1/auth/signup",
        json={"email": "usera@example.com", "password": "Password123!", "city": "Delhi"},
    )
    token_a = res_a.json()["token"]
    headers_a = {"Authorization": f"Bearer {token_a}"}

    # User B signup
    res_b = await client.post(
        "/api/v1/auth/signup",
        json={"email": "userb@example.com", "password": "Password123!", "city": "Pune"},
    )
    token_b = res_b.json()["token"]
    headers_b = {"Authorization": f"Bearer {token_b}"}

    # Profile update for User A
    upd = await client.patch(
        "/api/v1/users/me",
        headers=headers_a,
        json={"diet": "eggetarian", "allergens": ["peanut", "soy"], "budget_inr": 750},
    )
    assert upd.status_code == 200
    assert upd.json()["diet"] == "eggetarian"
    assert upd.json()["allergens"] == ["peanut", "soy"]
    assert upd.json()["budget_paise"] == 75000

    # User A creates a new default address
    addr_resp = await client.post(
        "/api/v1/addresses",
        headers=headers_a,
        json={
            "label": "Office",
            "address_line": "Connaught Place",
            "city": "Delhi",
            "lat": 28.6315,
            "lng": 77.2167,
            "is_default": True,
        },
    )
    assert addr_resp.status_code == 201
    addr_id = addr_resp.json()["address_id"]

    # User A has 2 addresses, only the new one is default
    list_a = await client.get("/api/v1/addresses", headers=headers_a)
    assert list_a.status_code == 200
    addrs_a = list_a.json()
    assert len(addrs_a) == 2
    assert sum(1 for a in addrs_a if a["is_default"]) == 1

    # User B cannot read, update, or delete User A's address -> 403
    get_b = await client.get(f"/api/v1/addresses/{addr_id}", headers=headers_b)
    assert get_b.status_code == 403
    patch_b = await client.patch(
        f"/api/v1/addresses/{addr_id}",
        headers=headers_b,
        json={"label": "Hacked"},
    )
    assert patch_b.status_code == 403
    del_b = await client.delete(f"/api/v1/addresses/{addr_id}", headers=headers_b)
    assert del_b.status_code == 403


@pytest.mark.asyncio
@pytest.mark.parametrize("diet", ["veg", "jain", "eggetarian", "nonveg"])
async def test_eval_token_all_diets_and_profile_access(
    client: AsyncClient, diet: str
):
    resp = await client.post(
        "/api/eval/token",
        json={
            "diet": diet,
            "allergens": ["peanut"],
            "city": "Hyderabad",
            "budget": 500,
        },
    )
    assert resp.status_code == 201
    token = resp.json()["token"]
    assert isinstance(token, str) and len(token) > 20

    headers = {"Authorization": f"Bearer {token}"}
    me = await client.get("/api/v1/users/me", headers=headers)
    assert me.status_code == 200
    me_data = me.json()
    assert me_data["diet"] == diet
    assert me_data["allergens"] == ["peanut"]
    assert me_data["city"] == "Hyderabad"
    assert me_data["budget_paise"] == 50000
    assert me_data["is_eval_user"] is True

    # Default city-center address created automatically
    addrs = await client.get("/api/v1/addresses", headers=headers)
    assert addrs.status_code == 200
    assert len(addrs.json()) == 1
    assert addrs.json()[0]["city"] == "Hyderabad"
    assert addrs.json()[0]["is_default"] is True
    assert addrs.json()[0]["lat"] == pytest.approx(17.3850)
    assert addrs.json()[0]["lng"] == pytest.approx(78.4867)
