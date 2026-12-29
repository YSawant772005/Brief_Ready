from fastapi import APIRouter, Response

from app.api.deps import (
    COOKIE_NAME,
    AddressHash,
    Context,
    NewWorkspaceId,
    Session,
    WorkspaceId,
)
from app.schemas.api import (
    CreateProject,
    ExportResult,
    ProjectCreated,
    ProjectDetail,
    ProjectListItem,
    RunStatus,
    UpdateProject,
)
from app.schemas.enums import ACTIVE_STATES
from app.services import brief, projects
from app.services.errors import run_active
from app.services.samples import Sample, samples
from app.services.views import latest_run, project_detail, project_list_item, run_status

router = APIRouter()


@router.get("/samples")
async def list_samples() -> list[Sample]:
    return list(samples())


@router.post("/projects", status_code=202)
async def create_project(
    body: CreateProject,
    context: Context,
    session: Session,
    workspace_id: NewWorkspaceId,
    ip_hash: AddressHash,
) -> ProjectCreated:
    return await projects.create_project(context, session, workspace_id, body, ip_hash)


@router.get("/projects")
async def list_projects(session: Session, workspace_id: NewWorkspaceId) -> list[ProjectListItem]:
    found = await projects.list_projects(session, workspace_id)
    return [await project_list_item(session, project) for project in found]


@router.get("/projects/{project_id}")
async def get_project(
    project_id: str, session: Session, workspace_id: WorkspaceId
) -> ProjectDetail:
    project = await projects.get_project(session, workspace_id, project_id)
    return await project_detail(session, project)


@router.get("/projects/{project_id}/run")
async def get_run(project_id: str, session: Session, workspace_id: WorkspaceId) -> RunStatus:
    project = await projects.get_project(session, workspace_id, project_id)
    return run_status(await latest_run(session, project.id))


@router.patch("/projects/{project_id}")
async def update_project(
    project_id: str,
    body: UpdateProject,
    context: Context,
    session: Session,
    workspace_id: WorkspaceId,
) -> ProjectDetail:
    project = await projects.update_project(context, session, workspace_id, project_id, body)
    return await project_detail(session, project)


@router.post("/projects/{project_id}/retry", status_code=202)
async def retry_project(
    project_id: str,
    context: Context,
    session: Session,
    workspace_id: WorkspaceId,
    ip_hash: AddressHash,
) -> ProjectDetail:
    project = await projects.retry(context, session, workspace_id, project_id, ip_hash)
    return await project_detail(session, project)


@router.delete("/projects/{project_id}", status_code=204)
async def delete_project(
    project_id: str, context: Context, session: Session, workspace_id: WorkspaceId
) -> None:
    await projects.delete_project(context, session, workspace_id, project_id)


@router.delete("/workspace", status_code=204)
async def delete_workspace(
    response: Response, context: Context, session: Session, workspace_id: WorkspaceId
) -> None:
    await projects.delete_workspace(context, session, workspace_id)
    response.delete_cookie(COOKIE_NAME)


@router.get("/projects/{project_id}/export")
async def export_project(
    project_id: str,
    session: Session,
    workspace_id: WorkspaceId,
    part: brief.Part = "brief",
    format: brief.Format = "markdown",
) -> ExportResult:
    project = await projects.get_project(session, workspace_id, project_id)
    detail = await project_detail(session, project)
    if detail.run.state in ACTIVE_STATES:
        raise run_active()
    return brief.export(detail, part, format)
