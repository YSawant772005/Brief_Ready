from functools import lru_cache
from pathlib import Path

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=ROOT / ".env", extra="ignore")

    app_env: str = "development"
    database_url: str = f"sqlite+aiosqlite:///{(ROOT / 'briefready.db').as_posix()}"
    cookie_secret: SecretStr = SecretStr("development-only-secret")
    frontend_dist: Path = ROOT / "frontend" / "dist"

    openrouter_api_key: SecretStr | None = None
    groq_api_key: SecretStr | None = None
    primary_model: str = "qwen/qwen3.5-27b"
    fallback_model: str = "qwen/qwen3.8-27b"
    model_timeout_seconds: float = 45
    run_timeout_seconds: float = 120

    runs_per_hour: int = 10
    runs_per_hour_per_address: int = 20
    daily_run_limit: int = 200
    retention_days: int = 30

    @property
    def is_production(self) -> bool:
        return self.app_env == "production"


@lru_cache
def get_settings() -> Settings:
    return Settings()
