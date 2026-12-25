from functools import lru_cache
from pathlib import Path
from typing import Literal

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
        Path(__file__).resolve().parents[3] / "02_Dataset" / "twiggy_genie_v1"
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
        if url.startswith("postgres://"):
            return "postgresql+asyncpg://" + url[len("postgres://") :]
        if url.startswith("postgresql://"):
            return "postgresql+asyncpg://" + url[len("postgresql://") :]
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


@lru_cache
def get_settings() -> Settings:
    """Return cached Settings instance."""
    return Settings()
