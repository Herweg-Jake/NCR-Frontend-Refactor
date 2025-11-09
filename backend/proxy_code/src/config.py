from typing import Any

from pydantic_settings import BaseSettings, SettingsConfigDict

from src.constants import Environment

class CustomBaseSettings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env", env_file_encoding="utf-8", extra="ignore"
    )

class Config(CustomBaseSettings):
    ENVIRONMENT: Environment = Environment.PRODUCTION
    APP_VERSION: str = "1"
    PROXY_SERVICE_NAME: str

    CORS_ORIGINS: list[str] = ["*"]
    CORS_ORIGINS_REGEX: str | None = None
    CORS_HEADERS: list[str] = ["*"]

settings = Config()

app_configs: dict[str, Any] = {"title": "NCR-Proxy API"}

if settings.ENVIRONMENT.is_deployed:
    app_configs["root_path"] = f"/v{settings.APP_VERSION}"

if not settings.ENVIRONMENT.is_debug:
    app_configs["openapi_url"] = None  # hide docs