"""Application configuration using Pydantic Settings."""
from typing import Any, List, Optional, Union
from urllib.parse import urlparse
from pydantic import field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Validated environment settings for Thought Trace backend service."""

    model_config = SettingsConfigDict(
        env_file=(".env", "backend/.env"),
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    # Core Application
    PROJECT_NAME: str = "Thought Trace API"
    ENVIRONMENT: str = "development"
    API_V1_STR: str = "/api/v1"
    HOST: str = "0.0.0.0"
    PORT: int = 8000

    # CORS Configuration
    CORS_ORIGINS: Union[List[str], str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ]

    # Local Development & Persistence Settings
    ALLOW_DEV_LOCAL_AUTH: bool = False
    USE_IN_MEMORY_REPOSITORIES: bool = False
    SQLITE_DB_PATH: Optional[str] = None

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def assemble_cors_origins(cls, value: Union[str, List[str]]) -> List[str]:
        if isinstance(value, str):
            # Support comma-separated strings or JSON-style arrays in env vars
            if value.startswith("[") and value.endswith("]"):
                # Clean brackets if user passed [url1, url2]
                value = value[1:-1]
            return [origin.strip().strip("'\"") for origin in value.split(",") if origin.strip()]
        if isinstance(value, list):
            return [str(origin).strip() for origin in value]
        return ["http://localhost:5173", "http://127.0.0.1:5173"]

    @model_validator(mode="after")
    def validate_production_cors_origins(self) -> "Settings":
        """Strictly validate CORS origins when running in production mode.

        In production:
        - Rejects default or explicit localhost/loopback origins.
        - Rejects insecure HTTP schemes.
        - Rejects wildcards ('*') when credential support is active.
        - Requires at least one explicitly configured HTTPS origin.
        """
        if not self.is_production:
            return self

        origins = self.CORS_ORIGINS if isinstance(self.CORS_ORIGINS, list) else [self.CORS_ORIGINS]

        if not origins:
            raise ValueError(
                "CORS_ORIGINS must be explicitly configured in production. "
                "Empty origin lists are prohibited."
            )

        for origin in origins:
            origin_str = str(origin).strip()
            if not origin_str:
                raise ValueError("CORS_ORIGINS cannot contain empty or whitespace entries.")

            if origin_str == "*":
                raise ValueError(
                    "Wildcard '*' CORS origin is strictly prohibited in production with credential support."
                )

            try:
                parsed = urlparse(origin_str)
            except Exception as err:
                raise ValueError(f"Malformed CORS origin '{origin_str}': {err}") from err

            if not parsed.scheme or not parsed.netloc:
                raise ValueError(
                    f"Invalid CORS origin '{origin_str}': Must be an absolute URL with scheme and host."
                )

            if parsed.scheme.lower() != "https":
                raise ValueError(
                    f"Insecure CORS origin '{origin_str}': Production origins must use 'https://'."
                )

            hostname = parsed.hostname.lower() if parsed.hostname else ""
            if (
                hostname in ("localhost", "127.0.0.1", "0.0.0.0", "::1")
                or hostname.endswith(".localhost")
            ):
                raise ValueError(
                    f"Localhost CORS origin '{origin_str}' is strictly prohibited in production mode. "
                    "Specify your production domain (e.g., https://app.thoughttrace.dev)."
                )

        return self

    @model_validator(mode="after")
    def validate_development_mode_flags(self) -> "Settings":
        """Strictly prohibit local development flags in production mode."""
        if self.is_production:
            if self.ALLOW_DEV_LOCAL_AUTH:
                raise ValueError(
                    "ALLOW_DEV_LOCAL_AUTH is strictly prohibited in production mode."
                )
            if self.USE_IN_MEMORY_REPOSITORIES:
                raise ValueError(
                    "USE_IN_MEMORY_REPOSITORIES is strictly prohibited in production mode."
                )

        return self


    @property
    def is_development(self) -> bool:
        return self.ENVIRONMENT.lower() == "development"

    @property
    def is_production(self) -> bool:
        return self.ENVIRONMENT.lower() == "production"

    @property
    def is_testing(self) -> bool:
        return self.ENVIRONMENT.lower() == "test"


settings = Settings()
