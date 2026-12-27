from functools import lru_cache
from pathlib import Path
from typing import Literal
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from pydantic import field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded strictly from environment variables / .env."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    app_env: Literal["development", "test", "production"] = "development"
    app_name: str = "Twiggy Genie Commerce Backend"
    debug: bool = False

    # Database
    database_url: str = "sqlite+aiosqlite:///./twiggy_genie.db"

    # Security & Auth
    jwt_secret: str = "dev-only-insecure-secret-do-not-use-in-prod-32bytes"
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 1440
    service_auth_token: str = "dev-only-service-token"
    allowed_origins: str = "http://localhost:3000"

    # Dataset
    dataset_path: str = str(
        Path(__file__).resolve().parents[4]
        / "02_Research_and_Dataset_Analysis"
        / "twiggy_genie_v1"
    )

    # Pricing, ETA, Preview & Simulator Defaults (Integer paise for money)
    delivery_fee_paise: int = 3000
    gst_rate: float = 0.05
    high_value_threshold_paise: int = 200000
    preview_ttl_minutes: int = 5
    simulator_stage_seconds: int = 15

    @field_validator("database_url")
    @classmethod
    def normalize_database_url(cls, value: str) -> str:
        url = value.strip()
        for prefix in ("export ", "DATABASE_URL=", "database_url=", "psql "):
            if url.lower().startswith(prefix.lower()):
                url = url[len(prefix) :].strip()
                if (url.startswith("'") and url.endswith("'")) or (
                    url.startswith('"') and url.endswith('"')
                ):
                    url = url[1:-1].strip()
        if (url.startswith("'") and url.endswith("'")) or (
            url.startswith('"') and url.endswith('"')
        ):
            url = url[1:-1].strip()
        url = "".join(url.split())

        if not url:
            raise ValueError(
                "DATABASE_URL is empty. Set it to a valid SQLite or PostgreSQL connection string."
            )

        if url.startswith("postgres://"):
            url = "postgresql+asyncpg://" + url[len("postgres://") :]
        elif url.startswith("postgresql://"):
            url = "postgresql+asyncpg://" + url[len("postgresql://") :]

        if url.startswith("postgresql+asyncpg://"):
            parts = urlsplit(url)
            if parts.query:
                filtered: list[tuple[str, str]] = []
                has_ssl = False
                sslmode_val: str | None = None
                for k, v in parse_qsl(parts.query, keep_blank_values=True):
                    lk = k.lower()
                    if lk == "channel_binding":
                        continue
                    if lk == "sslmode":
                        sslmode_val = v.lower()
                        continue
                    if lk == "ssl":
                        has_ssl = True
                    filtered.append((k, v))
                if not has_ssl and sslmode_val and sslmode_val != "disable":
                    filtered.append(("ssl", "require"))
                url = urlunsplit(
                    (
                        parts.scheme,
                        parts.netloc,
                        parts.path,
                        urlencode(filtered),
                        parts.fragment,
                    )
                )
        return url

    @field_validator("allowed_origins")
    @classmethod
    def normalize_origins(cls, value: str) -> str:
        return ",".join(o.strip() for o in value.split(",") if o.strip())

    @model_validator(mode="after")
    def validate_production_secrets(self) -> "Settings":
        if self.app_env == "production":
            insecure_markers = ("dev-only", "change-me", "changeme", "secret")
            if len(self.jwt_secret) < 32 or any(
                m in self.jwt_secret.lower() for m in insecure_markers
            ):
                raise ValueError(
                    "Production JWT_SECRET must be at least 32 characters and not a placeholder."
                )
            if len(self.service_auth_token) < 16 or any(
                m in self.service_auth_token.lower() for m in insecure_markers
            ):
                raise ValueError(
                    "Production SERVICE_AUTH_TOKEN must be set and not a placeholder."
                )
            if self.database_url.startswith("sqlite"):
                raise ValueError(
                    "Production DATABASE_URL must point to PostgreSQL, not SQLite."
                )
        return self


def describe_database_url(database_url: str) -> dict[str, str]:
    """Return non-sensitive connection metadata (scheme, host, database) without credentials."""
    parts = urlsplit(database_url)
    return {
        "scheme": parts.scheme or "unknown",
        "hostname": parts.hostname or "local",
        "database": parts.path.lstrip("/") or "(default)",
    }


@lru_cache
def get_settings() -> Settings:
    """Return cached Settings instance."""
    return Settings()
