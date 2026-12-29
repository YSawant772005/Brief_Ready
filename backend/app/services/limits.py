import math
from datetime import timedelta

from sqlalchemy import ColumnElement, false, func, select, true
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import Settings
from app.models import AnalysisRun, utcnow
from app.services.errors import AppError


async def check_limits(
    session: AsyncSession, settings: Settings, workspace_id: str, ip_hash: str | None
) -> None:
    hour, day = timedelta(hours=1), timedelta(days=1)
    rules: list[tuple[ColumnElement[bool], int, timedelta, str]] = [
        (AnalysisRun.workspace_id == workspace_id, settings.runs_per_hour, hour, "HOURLY_LIMIT"),
        (true(), settings.daily_run_limit, day, "DAILY_LIMIT"),
    ]
    if ip_hash:
        rules.append(
            (
                AnalysisRun.ip_hash == ip_hash,
                settings.runs_per_hour_per_address,
                hour,
                "HOURLY_LIMIT",
            )
        )
    now = utcnow()
    for condition, limit, window, code in rules:
        where = (condition, AnalysisRun.reused == false(), AnalysisRun.created_at > now - window)
        count = await session.scalar(select(func.count(AnalysisRun.id)).where(*where)) or 0
        if count < limit:
            continue
        # The run that has to leave the window before another one fits.
        blocking = await session.scalar(
            select(AnalysisRun.created_at)
            .where(*where)
            .order_by(AnalysisRun.created_at)
            .offset(max(count - limit, 0))
            .limit(1)
        )
        wait = (blocking + window - now) if blocking else window
        message = (
            "The daily analysis limit for this free service has been reached."
            if code == "DAILY_LIMIT"
            else "You have reached the hourly analysis limit."
        )
        raise AppError(
            429,
            code,
            message,
            headers={"Retry-After": str(max(1, math.ceil(wait.total_seconds())))},
        )
