"""Changes to items, conflicts and questions. Each returns the whole project."""

from fastapi import APIRouter
from pydantic import field_validator

from app.api.deps import Context, Session, WorkspaceId
from app.schemas import api
from app.schemas.api import ProjectDetail, ReopenItem, UpdateItem, UpdateQuestion
from app.services import review
from app.services.views import project_detail

router = APIRouter()


def _blank_as_none(value: object) -> object:
    return None if isinstance(value, str) and not value.strip() else value


# Same names and fields as the contracts; an empty note box is simply "no note".
class AddItem(api.AddItem):
    _note = field_validator("note", mode="before")(_blank_as_none)


class ConfirmItem(api.ConfirmItem):
    _note = field_validator("note", mode="before")(_blank_as_none)


class ResolveConflict(api.ResolveConflict):
    _note = field_validator("note", mode="before")(_blank_as_none)


@router.post("/projects/{project_id}/items", status_code=201)
async def add_item(
    project_id: str, body: AddItem, context: Context, session: Session, workspace_id: WorkspaceId
) -> ProjectDetail:
    project = await review.add_user_item(context, session, workspace_id, project_id, body)
    return await project_detail(session, project)


@router.patch("/items/{item_id}")
async def edit_item(
    item_id: str, body: UpdateItem, context: Context, session: Session, workspace_id: WorkspaceId
) -> ProjectDetail:
    project = await review.edit_item(context, session, workspace_id, item_id, body)
    return await project_detail(session, project)


@router.post("/items/{item_id}/confirm")
async def confirm_item(
    item_id: str, body: ConfirmItem, context: Context, session: Session, workspace_id: WorkspaceId
) -> ProjectDetail:
    project = await review.confirm_item(context, session, workspace_id, item_id, body)
    return await project_detail(session, project)


@router.post("/items/{item_id}/reopen")
async def reopen_item(
    item_id: str, body: ReopenItem, context: Context, session: Session, workspace_id: WorkspaceId
) -> ProjectDetail:
    project = await review.reopen_item(context, session, workspace_id, item_id, body)
    return await project_detail(session, project)


@router.post("/conflicts/{conflict_id}/resolve")
async def resolve_conflict(
    conflict_id: str,
    body: ResolveConflict,
    context: Context,
    session: Session,
    workspace_id: WorkspaceId,
) -> ProjectDetail:
    project = await review.resolve_conflict(context, session, workspace_id, conflict_id, body)
    return await project_detail(session, project)


@router.patch("/questions/{question_id}")
async def edit_question(
    question_id: str,
    body: UpdateQuestion,
    context: Context,
    session: Session,
    workspace_id: WorkspaceId,
) -> ProjectDetail:
    project = await review.edit_question(context, session, workspace_id, question_id, body)
    return await project_detail(session, project)
