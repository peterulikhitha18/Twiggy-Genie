from functools import lru_cache
from typing import Literal
from urllib.parse import urlsplit

from pydantic import field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class MCPSettings(BaseSettings):
    """MCP server configuration loaded from environment variables / .env."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    app_env: Literal["development", "test", "production"] = "development"
    mcp_server_name: str = "Twiggy Genie MCP Server"
    mcp_server_version: str = "0.1.0"
    mcp_host: str = "127.0.0.1"
    mcp_port: int = 8001
    mcp_path: str = "/mcp"
    log_level: Literal["DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"] = "INFO"

    # Commerce Backend
    backend_base_url: str = "http://127.0.0.1:8000"
    backend_timeout_seconds: float = 15.0

    # JWT Verification (aligned with Commerce Backend)
    jwt_secret: str = "dev-only-insecure-secret-do-not-use-in-prod-32bytes"
    jwt_algorithm: str = "HS256"

    # Auth metadata / Transport security
    public_base_url: str = "http://127.0.0.1:8001"
    allowed_origins: str = (
        "http://localhost:3000,http://127.0.0.1:3000,"
        "http://localhost:6274,http://127.0.0.1:6274"
    )
    allowed_hosts: str = "127.0.0.1:*,localhost:*,[::1]:*"
    stateless_http: bool = False

    @field_validator("backend_base_url", "public_base_url")
    @classmethod
    def strip_trailing_slash(cls, value: str) -> str:
        return value.rstrip("/")

    @field_validator("allowed_origins", "allowed_hosts")
    @classmethod
    def normalize_csv(cls, value: str) -> str:
        return ",".join(item.strip() for item in value.split(",") if item.strip())

    @model_validator(mode="after")
    def validate_production_secrets(self) -> "MCPSettings":
        if self.app_env == "production":
            insecure_markers = ("dev-only", "change-me", "changeme", "secret")
            if len(self.jwt_secret) < 32 or any(
                m in self.jwt_secret.lower() for m in insecure_markers
            ):
                raise ValueError(
                    "Production JWT_SECRET must be at least 32 characters and not a placeholder."
                )

        # Normalize ALLOWED_HOSTS (strip accidental scheme/path) and include PUBLIC_BASE_URL host
        normalized_hosts: list[str] = []
        seen_hosts: set[str] = set()

        def _add_host_entry(raw: str) -> None:
            entry = raw.strip()
            if not entry:
                return
            if "://" in entry:
                entry = urlsplit(entry).netloc
            entry = entry.rstrip("/")
            if not entry:
                return
            for candidate in (
                (entry, f"{entry}:*")
                if ":" not in entry and not entry.startswith("[")
                else (entry,)
            ):
                low = candidate.lower()
                if low not in seen_hosts:
                    seen_hosts.add(low)
                    normalized_hosts.append(candidate)

        for item in self.allowed_hosts.split(","):
            _add_host_entry(item)

        pub_netloc = urlsplit(self.public_base_url).netloc
        if pub_netloc:
            _add_host_entry(pub_netloc)

        self.allowed_hosts = ",".join(normalized_hosts)
        return self


@lru_cache
def get_mcp_settings() -> MCPSettings:
    """Return cached MCPSettings instance."""
    return MCPSettings()
