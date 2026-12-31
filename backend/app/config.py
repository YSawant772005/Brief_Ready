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

    groq_api_key: SecretStr | None = None
    # Free-plan limits apply per model, so each step has its own model and its own allowance.
    extract_model: str = "qwen/qwen3.8-27b"
    extract_fallback_model: str = "openai/gpt-oss-120b"
    support_model: str = "openai/gpt-oss-120b"
    support_fallback_model: str = "openai/gpt-oss-20b"
    conflict_model: str = "openai/gpt-oss-20b"
    conflict_fallback_model: str = "openai/gpt-oss-120b"
    rag_model: str = "openai/gpt-oss-20b"
    rag_fallback_model: str = "qwen/qwen3.8-27b"
    enable_cost_optimizations: bool = True
    model_timeout_seconds: float = 45
    run_timeout_seconds: float = 150
    max_request_chars: int = 6000

    runs_per_hour: int = 10
    runs_per_hour_per_address: int = 20
    daily_run_limit: int = 60
    retention_days: int = 30

    @property
    def is_production(self) -> bool:
        return self.app_env == "production"


@lru_cache
def get_settings() -> Settings:
    return Settings()
