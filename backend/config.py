"""Application configuration and secret key handling."""

from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict


class SecretKey:
    """Wrapper for sensitive string values that redacts itself in logs and repr."""

    def __init__(self, value: str) -> None:
        self._value = value

    def reveal(self) -> str:
        """Return the underlying secret string."""
        return self._value

    def __repr__(self) -> str:
        return "[REDACTED]"

    def __str__(self) -> str:
        return "[REDACTED]"

    def __bool__(self) -> bool:
        return bool(self._value)


class Settings(BaseSettings):
    """Runtime settings loaded from environment variables and .env."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    domain: str = "localhost"
    app_public_url: str = "http://localhost:8000"
    port: int = 8000
    ai_key_policy: Literal["hybrid", "byok_only", "server_only"] = "hybrid"
    openrouter_api_key: str = ""
    server_key_pin: str = ""
    default_openrouter_model: str = "deepseek/deepseek-v4.1-flash-1214"
    registration_promo_code: str = "diilka"

    def get_server_secret(self) -> SecretKey:
        """Return the server OpenRouter API key wrapped in SecretKey."""
        return SecretKey(self.openrouter_api_key)


settings = Settings()
