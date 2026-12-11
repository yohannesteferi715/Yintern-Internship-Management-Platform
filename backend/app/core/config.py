"""Environment-driven application configuration."""

from functools import lru_cache
import json
from typing import Annotated, Literal
from pydantic import field_validator, model_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    app_name: str = "Internship Management Platform API"
    app_env: Literal["development", "staging", "production", "test"] = "development"
    app_debug: bool = False
    api_v1_prefix: str = "/api/v1"
    cors_origins: Annotated[list[str], NoDecode] = ["http://localhost:5173"]
    database_url: str = (
        "postgresql+psycopg://internship:internship_dev_password@localhost:5433/internship_platform"
    )
    test_database_url: str = (
        "postgresql+psycopg://internship:internship_dev_password@localhost:5433/internship_platform_test"
    )
    activation_code_hmac_secret: str = "dev-only-replace-with-secure-random-hmac-secret"
    session_token_hmac_secret: str = "dev-only-replace-with-secure-random-session-secret"
    activation_code_ttl_days: int = 7
    activation_code_max_attempts: int = 5
    activation_ip_rate_limit_max: int = 10
    activation_ip_rate_limit_window_seconds: int = 900
    login_ip_rate_limit_max: int = 20
    login_ip_rate_limit_window_seconds: int = 300
    registration_ip_rate_limit_max: int = 10
    registration_ip_rate_limit_window_seconds: int = 900
    login_max_failed_attempts: int = 5
    login_lockout_minutes: int = 15
    session_ttl_hours: int = 24
    seed_super_admin_email: str | None = None
    seed_super_admin_password: str | None = None
    seed_super_admin_full_name: str = "Platform Super Admin"

    model_config = SettingsConfigDict(
        env_file=(".env", "../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @field_validator("cors_origins", mode="before")
    @classmethod
    def parse_cors_origins(cls, value: str | list[str]) -> list[str]:
        """Support JSON arrays or comma-separated CORS origins in environment variables."""
        if isinstance(value, str):
            stripped = value.strip()
            if stripped.startswith("["):
                parsed = json.loads(stripped)
                return [str(origin).strip() for origin in parsed if str(origin).strip()]
            return [origin.strip() for origin in stripped.split(",") if origin.strip()]
        return value

    @model_validator(mode="after")
    def validate_non_dev_secrets(self) -> "Settings":
        """Reject placeholder development secrets in staging or production (NFR-SEC-03)."""
        if self.app_env in {"staging", "production"}:
            if (
                self.activation_code_hmac_secret.startswith("dev-only-")
                or len(self.activation_code_hmac_secret) < 32
            ):
                raise ValueError(
                    "ACTIVATION_CODE_HMAC_SECRET must be at least 32 chars and non-default in staging/production"
                )
            if (
                self.session_token_hmac_secret.startswith("dev-only-")
                or len(self.session_token_hmac_secret) < 32
            ):
                raise ValueError(
                    "SESSION_TOKEN_HMAC_SECRET must be at least 32 chars and non-default in staging/production"
                )
            if "internship_dev_password" in self.database_url:
                raise ValueError(
                    "DATABASE_URL must not use the default development password in staging/production"
                )
        return self


@lru_cache
def get_settings() -> Settings:
    """Return cached application settings instance."""
    return Settings()
