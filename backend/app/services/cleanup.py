import asyncio
from datetime import timedelta

import structlog
from sqlalchemy import delete, select, update

from app.models import AnalysisRun, Project, Workspace, utcnow
from app.services.runs import AppContext

log = structlog.get_logger()

DAY = timedelta(days=1)


async def cleanup(context: AppContext) -> None:
    now = utcnow()
    idle_since = now - timedelta(days=context.settings.retention_days)
    async with context.write_lock, context.db.session() as session:
        await session.execute(delete(Project).where(Project.expires_at <= now))
        await session.execute(
            update(AnalysisRun).where(AnalysisRun.created_at < now - DAY).values(ip_hash=None)
        )
        # Runs of deleted projects only matter while they still count towards a daily limit.
        await session.execute(
            delete(AnalysisRun).where(
                AnalysisRun.project_id.is_(None), AnalysisRun.created_at < now - DAY
            )
        )
        await session.execute(
            delete(Workspace).where(
                Workspace.last_seen_at < idle_since,
                ~select(Project.id).where(Project.workspace_id == Workspace.id).exists(),
            )
        )
        await session.commit()


async def cleanup_daily(context: AppContext) -> None:
    while True:
        await asyncio.sleep(DAY.total_seconds())
        try:
            await cleanup(context)
        except Exception as error:
            log.error("cleanup_failed", error=type(error).__name__)
