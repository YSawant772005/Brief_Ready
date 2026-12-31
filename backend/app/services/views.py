"""Turns stored rows into the API shapes. Quotes are always cut from the request text here."""

from collections.abc import Iterable
from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import (
    AnalysisRun,
    BlockedClaimRow,
    Conflict,
    EvidenceSpan,
    Item,
    Project,
    Question,
    utcnow,
)
from app.schemas.api import (
    BlockedClaimView,
    ConfirmedItem,
    ConflictSideView,
    ConflictView,
    Evidence,
    MissingItem,
    ProjectDetail,
    ProjectListItem,
    ProjectTypeInfo,
    QuestionView,
    RunError,
    RunStatus,
    Summary,
    UnclearItem,
)
from app.schemas.enums import (
    ACTIVE_STATES,
    BlockedReason,
    Bucket,
    Category,
    ConflictKind,
    ConflictNature,
    ItemStatus,
    Modality,
    ProjectType,
    ProjectTypeSource,
    Provenance,
    RunState,
    SpanRole,
    UnclearReason,
)
from app.schemas.pipeline import ConflictSide, ScoreParts
from app.services.store import finish_run, project_items

STALE_AFTER = timedelta(seconds=240)

STAGE_LABELS = {
    RunState.QUEUED: "Waiting for a free slot",
    RunState.EXTRACTING: "Reading the request",
    RunState.VERIFYING: "Checking every quote",
    RunState.DISCOVERING: "Looking for missing decisions",
    RunState.DONE: "Review ready",
    RunState.DONE_LIMITED: "Review ready, with limits",
    RunState.FAILED: "Analysis failed",
}

TYPE_LABELS = {
    ProjectType.PROJECT: "General project",
    ProjectType.WEBSITE: "Website",
    ProjectType.ECOMMERCE: "Online store",
    ProjectType.WEB_APP: "Web app",
    ProjectType.MOBILE_APP: "Mobile app",
    ProjectType.DESIGN_ONLY: "Design only",
}

ERROR_MESSAGES = {
    "RUN_STALLED": "The analysis stopped before it finished. Please try again.",
    "ANALYSIS_FAILED": "The analysis could not be completed. Please try again.",
}

_CATEGORY_ORDER = {category: index for index, category in enumerate(Category)}


async def latest_run(session: AsyncSession, project_id: str) -> AnalysisRun:
    """A run without a recent heartbeat is marked failed as it is read."""
    query = (
        select(AnalysisRun)
        .where(AnalysisRun.project_id == project_id)
        .order_by(AnalysisRun.created_at.desc())
        .limit(1)
        .execution_options(populate_existing=True)
    )
    run = (await session.scalars(query)).one()
    if run.state in ACTIVE_STATES and utcnow() - (run.heartbeat_at or run.created_at) > STALE_AFTER:
        await finish_run(
            session, run.id, RunState.FAILED, error_code="RUN_STALLED", finished_at=utcnow()
        )
        await session.commit()
        run = (await session.scalars(query)).one()
    return run


def run_status(run: AnalysisRun) -> RunStatus:
    state = RunState(run.state)
    error = None
    if state == RunState.FAILED:
        code = run.error_code or "ANALYSIS_FAILED"
        error = RunError(code=code, message=ERROR_MESSAGES.get(code, "The analysis failed."))
    return RunStatus(
        state=state,
        stage_label=STAGE_LABELS[state],
        notices=run.notices or [],
        limited_reason=run.limited_reason,
        error=error,
        can_retry=state in (RunState.FAILED, RunState.DONE_LIMITED),
    )


def _evidence(text: str, spans: Iterable[EvidenceSpan]) -> list[Evidence]:
    return [
        Evidence(
            start=s.start_pos,
            end=s.end_pos,
            quote=text[s.start_pos : s.end_pos],
            role=SpanRole(s.role),
        )
        for s in spans
    ]


def _side(text: str, stored: dict[str, object]) -> ConflictSideView:
    side = ConflictSide.model_validate(stored)
    return ConflictSideView(
        statement=side.statement,
        evidence=[
            Evidence(start=s.start, end=s.end, quote=text[s.start : s.end], role=s.role)
            for s in side.spans
        ],
    )


async def _blocked(session: AsyncSession, project_id: str) -> list[BlockedClaimRow]:
    last_success = (
        select(AnalysisRun.id)
        .where(
            AnalysisRun.project_id == project_id,
            AnalysisRun.state.in_((RunState.DONE, RunState.DONE_LIMITED)),
        )
        .order_by(AnalysisRun.created_at.desc())
        .limit(1)
    )
    query = (
        select(BlockedClaimRow)
        .where(BlockedClaimRow.run_id == last_success.scalar_subquery())
        .order_by(BlockedClaimRow.created_at, BlockedClaimRow.id)
    )
    return list(await session.scalars(query))


def _summary(items: list[Item], blocked: int) -> Summary:
    live = [item for item in items if not item.dismissed]
    return Summary(
        confirmed=sum(i.status == ItemStatus.CONFIRMED for i in live),
        unclear=sum(i.status == ItemStatus.UNCLEAR for i in live),
        missing=sum(i.status == ItemStatus.MISSING for i in live),
        key_decisions_open=sum(
            i.status != ItemStatus.CONFIRMED and i.importance == 5 for i in live
        ),
        blocked=blocked,
    )


def confirmed_view(item: Item, text: str) -> ConfirmedItem:
    return ConfirmedItem(
        id=item.id,
        category=Category(item.category),
        statement=item.statement,
        user_text=item.user_text,
        dismissed=item.dismissed,
        version=item.version,
        provenance=Provenance(item.provenance),
        evidence=_evidence(text, item.spans),
        replaces_text=item.replaces_text,
        date_hint=item.date_hint,
        confirmation_note=item.confirmation_note,
        is_exclusion=item.modality == Modality.NEGATED,
        can_reopen=item.provenance == Provenance.USER_CONFIRMED,
        done=item.done,
    )


def unclear_view(item: Item, text: str, conflict_id: str | None) -> UnclearItem:
    return UnclearItem(
        id=item.id,
        category=Category(item.category),
        statement=item.statement,
        user_text=item.user_text,
        dismissed=item.dismissed,
        version=item.version,
        evidence=_evidence(text, item.spans),
        reason_code=UnclearReason(str(item.reason_code)),
        reason_text=item.reason_text or "",
        date_hint=item.date_hint,
        conflict_id=conflict_id,
    )


def missing_view(item: Item) -> MissingItem:
    return MissingItem(
        id=item.id,
        category=Category(item.category),
        statement=item.statement,
        user_text=item.user_text,
        dismissed=item.dismissed,
        version=item.version,
        importance=item.importance or 1,
        why=item.reason_text or "",
        graph_path=item.graph_path or [],
    )


async def project_detail(session: AsyncSession, project: Project) -> ProjectDetail:
    run = await latest_run(session, project.id)
    finished = run.state not in ACTIVE_STATES
    if finished:
        await session.refresh(project)
    text = project.request_text
    items = await project_items(session, project.id) if finished else []
    items.sort(key=lambda i: (_CATEGORY_ORDER[Category(i.category)], i.position))
    blocked = await _blocked(session, project.id) if finished else []

    conflicts: list[Conflict] = []
    questions: list[Question] = []
    if finished:
        conflicts = list(
            await session.scalars(
                select(Conflict)
                .where(Conflict.project_id == project.id, Conflict.state == "open")
                .order_by(Conflict.created_at, Conflict.id)
                .execution_options(populate_existing=True)
            )
        )
        questions = list(
            await session.scalars(
                select(Question)
                .where(Question.project_id == project.id, Question.active)
                .execution_options(populate_existing=True)
            )
        )

    by_id = {item.id: item for item in items}
    conflicts = [c for c in conflicts if not by_id[c.item_id].dismissed]
    conflict_of = {c.item_id: c.id for c in conflicts}
    open_questions = [
        q
        for q in questions
        if not by_id[q.item_id].dismissed and by_id[q.item_id].status != ItemStatus.CONFIRMED
    ]
    open_questions.sort(key=lambda q: (q.rank, -q.score, q.id))

    missing = [i for i in items if i.status == ItemStatus.MISSING]
    missing.sort(key=lambda i: -(i.importance or 1))

    return ProjectDetail(
        id=project.id,
        title=project.title,
        request_text=text,
        received_on=project.received_on,
        notes=project.notes,
        created_at=project.created_at,
        expires_at=project.expires_at,
        project_type=ProjectTypeInfo(
            id=ProjectType(project.project_type),
            label=TYPE_LABELS[ProjectType(project.project_type)],
            source=ProjectTypeSource(project.project_type_source),
        ),
        run=run_status(run),
        summary=_summary(items, len(blocked)),
        confirmed=[confirmed_view(i, text) for i in items if i.status == ItemStatus.CONFIRMED],
        unclear=[
            unclear_view(i, text, conflict_of.get(i.id))
            for i in items
            if i.status == ItemStatus.UNCLEAR
        ],
        missing=[missing_view(i) for i in missing],
        conflicts=[
            ConflictView(
                id=c.id,
                item_id=c.item_id,
                kind=ConflictKind(c.kind),
                nature=ConflictNature(c.nature),
                explanation=c.explanation,
                side_a=_side(text, c.side_a),
                side_b=_side(text, c.side_b),
            )
            for c in conflicts
        ],
        questions=[
            QuestionView(
                id=q.id,
                item_id=q.item_id,
                rank=rank,
                bucket=Bucket(q.bucket),
                text=q.text,
                user_text=q.user_text,
                reason=q.reason,
                graph_path=by_id[q.item_id].graph_path or [],
                score=q.score,
                score_parts=ScoreParts.model_validate(q.score_parts),
                included=q.included,
            )
            for rank, q in enumerate(open_questions, start=1)
        ],
        blocked_claims=[
            BlockedClaimView(
                statement=b.statement,
                claimed_quote=b.claimed_quote,
                reason_code=BlockedReason(b.reason_code),
                reason_text=b.reason_text,
            )
            for b in blocked
        ],
    )


async def project_list_item(session: AsyncSession, project: Project) -> ProjectListItem:
    run = await latest_run(session, project.id)
    finished = run.state not in ACTIVE_STATES
    items = await project_items(session, project.id) if finished else []
    blocked = await _blocked(session, project.id) if finished else []
    return ProjectListItem(
        id=project.id,
        title=project.title,
        created_at=project.created_at,
        expires_at=project.expires_at,
        state=RunState(run.state),
        summary=_summary(items, len(blocked)),
    )
