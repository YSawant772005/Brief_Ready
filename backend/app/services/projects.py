from datetime import date, timedelta

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import AnalysisRun, Project, Workspace, new_id, utcnow
from app.schemas.api import AddClientReply, CreateProject, ProjectCreated, RunStatus, UpdateProject
from app.schemas.enums import ACTIVE_STATES, ProjectTypeSource, RunState
from app.services import rag, request_cache, samples
from app.services.errors import AppError, not_found, run_active
from app.services.limits import check_limits
from app.services.runs import AppContext, record_result
from app.services.store import sync_discovery
from app.services.views import latest_run, run_status

MIN_REQUEST_CHARS = 10


async def get_project(session: AsyncSession, workspace_id: str, project_id: str) -> Project:
    project = await session.scalar(
        select(Project)
        .where(
            Project.id == project_id,
            Project.workspace_id == workspace_id,
            Project.expires_at > utcnow(),
        )
        .execution_options(populate_existing=True)
    )
    if project is None:
        raise not_found()
    return project


async def list_projects(session: AsyncSession, workspace_id: str) -> list[Project]:
    query = (
        select(Project)
        .where(Project.workspace_id == workspace_id, Project.expires_at > utcnow())
        .order_by(Project.created_at.desc())
    )
    return list(await session.scalars(query))


def clean_request(raw: str, max_chars: int) -> str:
    text = raw.replace("\r\n", "\n").replace("\x00", "")
    length = len(text.strip())
    if length < MIN_REQUEST_CHARS or not any(c.isalpha() for c in text):
        raise AppError(
            422,
            "REQUEST_TOO_SHORT",
            "Paste at least a sentence from your client.",
            field="request_text",
        )
    if length > max_chars or len(text) > max_chars * 2:
        raise AppError(
            422,
            "REQUEST_TOO_LONG",
            f"The request can be at most {max_chars:,} characters.",
            field="request_text",
        )
    try:
        text.encode("utf-8")
    except UnicodeEncodeError:
        raise AppError(
            422,
            "VALIDATION_ERROR",
            "The request contains characters that cannot be read.",
            field="request_text",
        ) from None
    return text


def default_title(text: str) -> str:
    words = text.split()
    title = " ".join(words[:6])[:80].rstrip(" .,;:!?-")
    return title or "Untitled project"


async def _new_run(
    context: AppContext,
    session: AsyncSession,
    workspace_id: str,
    project: Project,
    ip_hash: str | None,
    *,
    allow_request_cache: bool = False,
) -> RunStatus:
    """Call with the write lock held; the lock is what makes the limit check reliable."""
    cached = None
    is_sample_hit = False
    sample = samples.match(project.request_text) if project.received_on is None else None
    if sample:
        cached = await samples.load(session, context.settings, sample)
        is_sample_hit = cached is not None
    if not is_sample_hit:
        await check_limits(session, context.settings, workspace_id, ip_hash)
    if cached is None and allow_request_cache:
        cached = await request_cache.match_initial_request(
            session, context.settings, workspace_id, project.request_text, project.received_on
        )
    run = AnalysisRun(
        id=new_id(),
        project_id=project.id,
        workspace_id=workspace_id,
        ip_hash=ip_hash,
        reused=is_sample_hit,
        heartbeat_at=utcnow(),
    )
    session.add(run)
    await session.flush()
    if cached is not None:
        await record_result(session, run.id, project.id, cached)
    await session.commit()
    if cached is None:
        context.start_run(run.id, project.id)
    return run_status(await latest_run(session, project.id))


async def create_project(
    context: AppContext,
    session: AsyncSession,
    workspace_id: str,
    body: CreateProject,
    ip_hash: str | None,
) -> ProjectCreated:
    text = clean_request(body.request_text, context.settings.max_request_chars)
    if body.received_on and body.received_on > date.today() + timedelta(days=1):
        raise AppError(
            422,
            "VALIDATION_ERROR",
            "The date received cannot be in the future.",
            field="received_on",
        )
    async with context.write_lock:
        project = Project(
            id=new_id(),
            workspace_id=workspace_id,
            title=body.title or default_title(text),
            request_text=text,
            received_on=body.received_on,
            expires_at=utcnow() + timedelta(days=context.settings.retention_days),
        )
        session.add(project)
        await session.flush()
        status = await _new_run(
            context, session, workspace_id, project, ip_hash, allow_request_cache=True
        )
    return ProjectCreated(project_id=project.id, run=status)


async def add_client_reply(
    context: AppContext,
    session: AsyncSession,
    workspace_id: str,
    project_id: str,
    body: AddClientReply,
    ip_hash: str | None,
) -> Project:
    raw = body.reply_text.replace("\r\n", "\n").replace("\x00", "").strip()
    if len(raw) < 3 or not any(c.isalnum() for c in raw):
        raise AppError(
            422,
            "REPLY_TOO_SHORT",
            "Paste the client's reply before analysing again.",
            field="reply_text",
        )
    try:
        raw.encode("utf-8")
    except UnicodeEncodeError:
        raise AppError(
            422,
            "VALIDATION_ERROR",
            "The reply contains characters that cannot be read.",
            field="reply_text",
        ) from None

    async with context.write_lock:
        project = await get_project(session, workspace_id, project_id)
        run = await latest_run(session, project.id)
        if run.state in ACTIVE_STATES:
            raise run_active()
        combined = f"{project.request_text.rstrip()}\n\n--- Client reply ---\n{raw}"
        if len(combined.strip()) > context.settings.max_request_chars:
            raise AppError(
                422,
                "REQUEST_TOO_LONG",
                (
                    "The combined messages can be at most "
                    f"{context.settings.max_request_chars:,} characters."
                ),
                field="reply_text",
            )
        project.request_text = combined
        await session.flush()
        await _new_run(context, session, workspace_id, project, ip_hash)
    return await get_project(session, workspace_id, project_id)


async def retry(
    context: AppContext,
    session: AsyncSession,
    workspace_id: str,
    project_id: str,
    ip_hash: str | None,
) -> Project:
    async with context.write_lock:
        project = await get_project(session, workspace_id, project_id)
        run = await latest_run(session, project.id)
        if run.state in ACTIVE_STATES:
            raise run_active()
        if run.state == RunState.DONE:
            raise AppError(409, "RETRY_NOT_ALLOWED", "The last analysis already succeeded.")
        await _new_run(context, session, workspace_id, project, ip_hash)
    return await get_project(session, workspace_id, project_id)


async def update_project(
    context: AppContext,
    session: AsyncSession,
    workspace_id: str,
    project_id: str,
    body: UpdateProject,
) -> Project:
    async with context.write_lock:
        project = await get_project(session, workspace_id, project_id)
        sent = body.model_fields_set
        if "title" in sent and body.title is not None:
            project.title = body.title
        if "notes" in sent and body.notes is not None:
            project.notes = body.notes
        if "project_type" in sent and body.project_type is not None:
            if (await latest_run(session, project.id)).state in ACTIVE_STATES:
                raise run_active()
            project.project_type = body.project_type
            project.project_type_source = ProjectTypeSource.USER
            await sync_discovery(session, project)
        await rag.sync_project_document(session, project)
        await session.commit()
        return project


async def delete_project(
    context: AppContext, session: AsyncSession, workspace_id: str, project_id: str
) -> None:
    async with context.write_lock:
        project = await get_project(session, workspace_id, project_id)
        await session.execute(delete(Project).where(Project.id == project.id))
        await session.commit()


async def delete_workspace(context: AppContext, session: AsyncSession, workspace_id: str) -> None:
    async with context.write_lock:
        await session.execute(delete(Project).where(Project.workspace_id == workspace_id))
        await session.execute(delete(Workspace).where(Workspace.id == workspace_id))
        await session.commit()
