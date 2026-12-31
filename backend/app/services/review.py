"""What the user can change. Every function commits and returns the affected project."""

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Conflict, Item, Project, Question, new_id, utcnow
from app.schemas.api import (
    AddItem,
    ConfirmItem,
    ReopenItem,
    ResolveConflict,
    UpdateItem,
    UpdateQuestion,
)
from app.schemas.enums import ACTIVE_STATES, ItemStatus, Provenance
from app.schemas.pipeline import ConflictSide, ItemDraft
from app.services import rag
from app.services.errors import AppError, not_found, run_active
from app.services.runs import AppContext
from app.services.store import add_item, project_items, sync_discovery
from app.services.views import confirmed_view, latest_run, missing_view, unclear_view


async def _owned_project(session: AsyncSession, workspace_id: str, project_id: str) -> Project:
    """The project, only if it is this workspace's, unexpired and not being analysed."""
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
    if (await latest_run(session, project.id)).state in ACTIVE_STATES:
        raise run_active()
    return project


async def _owned_item(session: AsyncSession, workspace_id: str, item_id: str) -> Item:
    item = await session.get(Item, item_id, populate_existing=True)
    if item is None:
        raise not_found()
    await _owned_project(session, workspace_id, item.project_id)
    return item


async def _claim_version(session: AsyncSession, item: Item, version: int) -> None:
    changed = await session.execute(
        update(Item).where(Item.id == item.id, Item.version == version).values(version=version + 1)
    )
    if changed.rowcount:  # type: ignore[attr-defined]
        return
    await session.rollback()
    await session.refresh(item)
    project = await session.get(Project, item.project_id)
    assert project is not None
    view = (
        confirmed_view(item, project.request_text)
        if item.status == ItemStatus.CONFIRMED
        else unclear_view(item, project.request_text, None)
        if item.status == ItemStatus.UNCLEAR
        else missing_view(item)
    )
    raise AppError(
        409,
        "VERSION_CONFLICT",
        "This item was changed somewhere else. Your text has not been saved.",
        field="version",
        extra={"item": view.model_dump(mode="json")},
    )


async def _finish(session: AsyncSession, project_id: str, *, rediscover: bool) -> Project:
    project = await session.get(Project, project_id)
    assert project is not None
    project.updated_at = utcnow()
    if rediscover:
        await sync_discovery(session, project)
    await rag.sync_project_document(session, project)
    await session.commit()
    return project


async def add_user_item(
    context: AppContext,
    session: AsyncSession,
    workspace_id: str,
    project_id: str,
    body: AddItem,
) -> Project:
    async with context.write_lock:
        project = await _owned_project(session, workspace_id, project_id)
        items = await project_items(session, project.id)
        draft = ItemDraft(
            key=f"user:{new_id()}",
            status=ItemStatus.CONFIRMED,
            category=body.category,
            provenance=Provenance.USER_ADDED,
            statement=body.text,
        )
        await add_item(
            session,
            project,
            draft,
            position=max((item.position for item in items), default=0) + 1,
            confirmation_note=body.note,
        )
        return await _finish(session, project.id, rediscover=True)


async def edit_item(
    context: AppContext,
    session: AsyncSession,
    workspace_id: str,
    item_id: str,
    body: UpdateItem,
) -> Project:
    async with context.write_lock:
        item = await _owned_item(session, workspace_id, item_id)
        await _claim_version(session, item, body.version)
        sent = body.model_fields_set
        dismissal_changed = False
        if "user_text" in sent:
            # Restoring a confirmed item goes back to the answer, not to the unsettled wording.
            item.user_text = body.user_text if body.user_text is not None else item.answer
        if "done" in sent and body.done is not None:
            item.done = body.done
        if "dismissed" in sent and body.dismissed is not None:
            dismissal_changed = item.dismissed != body.dismissed
            item.dismissed = body.dismissed
        return await _finish(session, item.project_id, rediscover=dismissal_changed)


def _mark_confirmed(item: Item, answer: str, note: str | None) -> None:
    item.original_status = item.status
    item.original_provenance = item.provenance
    item.original_user_text = item.user_text
    item.original_modality = item.modality
    item.status = ItemStatus.CONFIRMED
    item.provenance = Provenance.USER_CONFIRMED
    item.confirmation_note = note
    item.answer = answer
    item.user_text = answer
    # The user's answer replaces the client's wording, including any "no".
    item.modality = None
    item.dismissed = False


async def _resolve_conflicts(session: AsyncSession, item: Item) -> None:
    await session.execute(
        update(Conflict)
        .where(Conflict.item_id == item.id, Conflict.state == "open")
        .values(state="resolved", resolution="other")
    )


def _require_open(item: Item) -> None:
    if item.status == ItemStatus.CONFIRMED:
        raise AppError(409, "ALREADY_CONFIRMED", "This item is already confirmed.")


async def confirm_item(
    context: AppContext,
    session: AsyncSession,
    workspace_id: str,
    item_id: str,
    body: ConfirmItem,
) -> Project:
    async with context.write_lock:
        item = await _owned_item(session, workspace_id, item_id)
        await _claim_version(session, item, body.version)
        _require_open(item)
        _mark_confirmed(item, body.answer, body.note)
        await _resolve_conflicts(session, item)
        return await _finish(session, item.project_id, rediscover=True)


async def reopen_item(
    context: AppContext,
    session: AsyncSession,
    workspace_id: str,
    item_id: str,
    body: ReopenItem,
) -> Project:
    async with context.write_lock:
        item = await _owned_item(session, workspace_id, item_id)
        await _claim_version(session, item, body.version)
        if item.provenance != Provenance.USER_CONFIRMED or item.original_status is None:
            raise AppError(409, "REOPEN_NOT_ALLOWED", "Only your own confirmations can be undone.")
        assert item.original_provenance is not None
        item.status = item.original_status
        item.provenance = item.original_provenance
        item.user_text = item.original_user_text
        item.modality = item.original_modality
        item.confirmation_note = None
        item.answer = None
        item.original_status = item.original_provenance = None
        item.original_user_text = item.original_modality = None
        item.done = False
        await session.execute(
            update(Conflict)
            .where(Conflict.item_id == item.id)
            .values(state="open", resolution=None)
        )
        return await _finish(session, item.project_id, rediscover=True)


async def resolve_conflict(
    context: AppContext,
    session: AsyncSession,
    workspace_id: str,
    conflict_id: str,
    body: ResolveConflict,
) -> Project:
    async with context.write_lock:
        conflict = await session.get(Conflict, conflict_id, populate_existing=True)
        if conflict is None:
            raise not_found()
        item = await _owned_item(session, workspace_id, conflict.item_id)
        if conflict.state != "open":
            raise AppError(409, "CONFLICT_RESOLVED", "This conflict has already been settled.")
        if body.choice == "other":
            if body.answer is None:
                raise AppError(422, "VALIDATION_ERROR", "Write the answer.", field="answer")
            answer = body.answer
        else:
            side = conflict.side_a if body.choice == "kept_a" else conflict.side_b
            answer = ConflictSide.model_validate(side).statement
        _require_open(item)
        await _claim_version(session, item, item.version)
        _mark_confirmed(item, answer, body.note)
        await _resolve_conflicts(session, item)
        conflict.resolution = body.choice
        conflict.state = "resolved"
        return await _finish(session, item.project_id, rediscover=True)


async def edit_question(
    context: AppContext,
    session: AsyncSession,
    workspace_id: str,
    question_id: str,
    body: UpdateQuestion,
) -> Project:
    async with context.write_lock:
        question = await session.get(Question, question_id, populate_existing=True)
        if question is None:
            raise not_found()
        await _owned_project(session, workspace_id, question.project_id)
        sent = body.model_fields_set
        if "user_text" in sent:
            question.user_text = body.user_text
        if "included" in sent and body.included is not None:
            question.included = body.included
            question.included_by_user = True
        return await _finish(session, question.project_id, rediscover=False)
