"""Runs analyses as in-process tasks and records their progress."""

import asyncio
import time
from datetime import date

import structlog
from sqlalchemy import update
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import Settings
from app.db import Database
from app.models import AnalysisRun, Project, utcnow
from app.pipeline import runner
from app.schemas.enums import ACTIVE_STATES, RunState
from app.schemas.pipeline import AnalysisResult
from app.services import request_cache, samples
from app.services.store import finish_run, project_items, save_result, to_draft

log = structlog.get_logger()

HEARTBEAT_SECONDS = 20


class AppContext:
    def __init__(self, settings: Settings, db: Database) -> None:
        self.settings = settings
        self.db = db
        # One process serves everything, so this is enough to keep changes from interleaving.
        self.write_lock = asyncio.Lock()
        self.tasks: set[asyncio.Task[None]] = set()

    def start_run(self, run_id: str, project_id: str) -> None:
        task = asyncio.create_task(execute_run(self, run_id, project_id))
        self.tasks.add(task)
        task.add_done_callback(self.tasks.discard)

    async def stop(self) -> None:
        for task in list(self.tasks):
            task.cancel()
        await asyncio.gather(*self.tasks, return_exceptions=True)


async def record_result(
    session: AsyncSession, run_id: str, project_id: str, result: AnalysisResult
) -> bool:
    """False if the run was already ended or its project deleted. The caller commits."""
    claimed = await finish_run(
        session,
        run_id,
        result.state,
        limited_reason=result.limited_reason,
        notices=result.notices,
        model=result.meta.model,
        host=result.meta.host,
        prompt_versions=result.meta.prompt_versions,
        graph_version=result.meta.graph_version,
        metrics=result.meta.metrics,
        finished_at=utcnow(),
    )
    project = await session.get(Project, project_id)
    run = await session.get(AnalysisRun, run_id)
    if not claimed or project is None or run is None:
        return False
    await save_result(session, project, run, result)
    return True


async def execute_run(context: AppContext, run_id: str, project_id: str) -> None:
    started = time.monotonic()
    last_stage = started
    state = RunState.QUEUED

    async def beat() -> None:
        async with context.db.session() as session:
            await session.execute(
                update(AnalysisRun)
                .where(AnalysisRun.id == run_id, AnalysisRun.state.in_(ACTIVE_STATES))
                .values(state=state, heartbeat_at=utcnow())
            )
            await session.commit()

    async def on_stage(stage: RunState) -> None:
        nonlocal state, last_stage
        if stage in ACTIVE_STATES:
            state = stage
            last_stage = time.monotonic()
            await beat()

    async def keep_alive() -> None:
        # Stops once the engine has been silent too long, so a hung run goes stale.
        while time.monotonic() - last_stage < context.settings.run_timeout_seconds + 30:
            await asyncio.sleep(HEARTBEAT_SECONDS)
            try:
                await beat()
            except Exception as error:
                log.warning("heartbeat_failed", run_id=run_id, error=type(error).__name__)

    ticker = asyncio.create_task(keep_alive())
    try:
        async with context.db.session() as session:
            project = await session.get(Project, project_id)
            if project is None:
                return
            text: str = project.request_text
            received_on: date | None = project.received_on
            workspace_id: str = project.workspace_id
            prior_drafts = None
            if "--- Client reply ---" in text:
                existing_items = await project_items(session, project_id)
                prior_drafts = [to_draft(i) for i in existing_items if not i.dismissed]
        result = await runner.analyse(text, received_on, on_stage, prior_items=prior_drafts)
        async with context.write_lock, context.db.session() as session:
            if not await record_result(session, run_id, project_id, result):
                return
            await request_cache.store_initial_result(
                session, context.settings, workspace_id, text, received_on, result
            )
            await session.commit()
        log.info(
            "run_finished",
            run_id=run_id,
            state=result.state,
            model=result.meta.model,
            seconds=round(time.monotonic() - started, 2),
            metrics=result.meta.metrics,
        )
        sample = samples.match(text) if received_on is None else None
        if sample:
            async with context.db.session() as session:
                await samples.store(session, context.settings, sample, result)
                await session.commit()
    except Exception as error:
        # The type only: messages from parsing or the database can contain request text.
        log.error("run_failed", run_id=run_id, error=type(error).__name__)
        async with context.db.session() as session:
            await finish_run(
                session,
                run_id,
                RunState.FAILED,
                error_code="ANALYSIS_FAILED",
                finished_at=utcnow(),
            )
            await session.commit()
    finally:
        ticker.cancel()
