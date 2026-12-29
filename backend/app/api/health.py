from typing import Literal

import structlog
from fastapi import APIRouter
from sqlalchemy import text

from app.api.deps import Context, Session
from app.knowledge.loader import load_graph
from app.schemas.api import Health
from app.schemas.pipeline import StrictModel
from app.services.errors import AppError

router = APIRouter()
log = structlog.get_logger()


class Readiness(StrictModel):
    status: Literal["ok"]
    model_key_configured: bool


@router.get("/health")
async def health() -> Health:
    return Health(status="ok")


@router.get("/ready")
async def ready(context: Context, session: Session) -> Readiness:
    try:
        await session.execute(text("SELECT 1"))
    except Exception as error:
        log.error("database_unavailable", error=type(error).__name__)
        raise AppError(503, "DATABASE_UNAVAILABLE", "The database cannot be reached.") from None
    try:
        load_graph()
    except Exception as error:
        log.error("graph_unavailable", error=type(error).__name__)
        raise AppError(503, "GRAPH_UNAVAILABLE", "The decision graph could not load.") from None
    key = context.settings.groq_api_key
    return Readiness(status="ok", model_key_configured=bool(key and key.get_secret_value().strip()))
