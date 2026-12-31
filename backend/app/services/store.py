"""Every engine-produced or user-added item is written here, behind the golden-rule guard."""

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import (
    AnalysisRun,
    BlockedClaimRow,
    Conflict,
    EvidenceSpan,
    Item,
    Project,
    Question,
)
from app.pipeline import runner
from app.schemas.enums import (
    Category,
    ItemStatus,
    MatchKind,
    Modality,
    ProjectType,
    ProjectTypeSource,
    Provenance,
    RunState,
    SpanRole,
    UnclearReason,
    ValueType,
)
from app.schemas.pipeline import AnalysisResult, ItemDraft, QuestionDraft, Span
from app.services import rag


class EvidenceViolation(Exception):
    pass


def check_spans(spans: list[Span], text_length: int) -> None:
    if any(not 0 <= span.start < span.end <= text_length for span in spans):
        raise EvidenceViolation("span outside the request text")


def check_draft(draft: ItemDraft, text_length: int) -> None:
    check_spans(draft.spans, text_length)
    if draft.status != ItemStatus.CONFIRMED:
        return
    if draft.provenance == Provenance.DECISION_GRAPH:
        raise EvidenceViolation("a graph decision cannot be confirmed")
    if draft.provenance == Provenance.CLIENT_REQUEST and not any(
        span.role == SpanRole.SUPPORT for span in draft.spans
    ):
        raise EvidenceViolation("confirmed item without evidence")


async def add_item(
    session: AsyncSession,
    project: Project,
    draft: ItemDraft,
    *,
    position: int,
    run_id: str | None = None,
    confirmation_note: str | None = None,
    key: str | None = None,
) -> Item:
    check_draft(draft, len(project.request_text))
    item = Item(
        project_id=project.id,
        run_id=run_id,
        key=key or draft.key,
        status=draft.status,
        category=draft.category,
        provenance=draft.provenance,
        statement=draft.statement,
        modality=draft.modality,
        reason_code=draft.reason_code,
        reason_text=draft.reason_text,
        concept_id=draft.concept_id,
        value_type=draft.value_type,
        value_text=draft.value_text,
        date_hint=draft.date_hint,
        replaces_text=draft.replaces_text,
        graph_path=draft.graph_path,
        importance=draft.importance,
        confirmation_note=confirmation_note,
        position=position,
        spans=[
            EvidenceSpan(
                start_pos=span.start,
                end_pos=span.end,
                match_kind=span.match_kind,
                role=span.role,
            )
            for span in draft.spans
        ],
    )
    session.add(item)
    await session.flush()
    return item


async def project_items(session: AsyncSession, project_id: str) -> list[Item]:
    query = select(Item).where(Item.project_id == project_id).order_by(Item.position, Item.id)
    return list(await session.scalars(query.execution_options(populate_existing=True)))


def to_draft(item: Item) -> ItemDraft:
    return ItemDraft(
        key=item.key,
        status=ItemStatus(item.status),
        category=Category(item.category),
        provenance=Provenance(item.provenance),
        statement=item.user_text or item.statement,
        spans=[
            Span(
                start=span.start_pos,
                end=span.end_pos,
                match_kind=MatchKind(span.match_kind),
                role=SpanRole(span.role),
            )
            for span in item.spans
        ],
        modality=Modality(item.modality) if item.modality else None,
        reason_code=UnclearReason(item.reason_code) if item.reason_code else None,
        reason_text=item.reason_text,
        concept_id=item.concept_id,
        value_type=ValueType(item.value_type) if item.value_type else None,
        value_text=item.value_text,
        date_hint=item.date_hint,
        replaces_text=item.replaces_text,
        graph_path=item.graph_path or [],
        importance=item.importance,
    )


def is_rebuildable(item: Item) -> bool:
    """Built from the decision graph and untouched, so rediscovery may replace or remove it."""
    graph_built = item.status == ItemStatus.MISSING or (
        item.status == ItemStatus.UNCLEAR and item.key.startswith("mentioned:")
    )
    return graph_built and item.user_text is None and not item.dismissed


def is_edited(item: Item) -> bool:
    return (
        item.provenance in (Provenance.USER_ADDED, Provenance.USER_CONFIRMED)
        or item.user_text is not None
        or item.dismissed
        or item.done
    )


def _new_question(project_id: str, item_id: str, draft: QuestionDraft) -> Question:
    return Question(
        project_id=project_id,
        item_id=item_id,
        text=draft.text,
        reason=draft.reason,
        score=draft.score,
        score_parts=draft.score_parts.model_dump(),
        rank=draft.rank,
        bucket=draft.bucket,
        included=draft.bucket == "ask_first",
    )


async def sync_discovery(session: AsyncSession, project: Project) -> None:
    """Rebuild untouched graph items and the ranking; everything the user touched stays."""
    await session.flush()
    items = await project_items(session, project.id)
    kept = [item for item in items if not is_rebuildable(item)]
    result = runner.rediscover(
        project.request_text,
        ProjectType(project.project_type),
        [to_draft(item) for item in kept],
        dismissed_keys=frozenset(item.key for item in kept if item.dismissed),
    )

    by_key = {item.key: item for item in items}
    position = max((item.position for item in items), default=0)
    returned: set[str] = set()
    for draft in result.missing:
        # A newly relevant decision that the text mentions comes back Unclear, never Confirmed.
        if draft.status == ItemStatus.CONFIRMED or (
            draft.status == ItemStatus.MISSING and draft.provenance != Provenance.DECISION_GRAPH
        ):
            raise EvidenceViolation("rediscovery may only return open decisions")
        returned.add(draft.key)
        existing = by_key.get(draft.key)
        if existing is None:
            position += 1
            by_key[draft.key] = await add_item(session, project, draft, position=position)
        elif is_rebuildable(existing):
            check_draft(draft, len(project.request_text))
            existing.statement = draft.statement
            existing.reason_text = draft.reason_text
            existing.graph_path = draft.graph_path
            existing.importance = draft.importance
    for item in items:
        if is_rebuildable(item) and item.key not in returned:
            del by_key[item.key]
            await session.delete(item)
    await session.flush()

    query = select(Question).where(Question.project_id == project.id)
    questions = {q.item_id: q for q in await session.scalars(query)}
    for question in questions.values():
        question.active = False
    for draft_question in result.questions:
        target = by_key.get(draft_question.item_key)
        if target is None:
            continue
        current = questions.get(target.id)
        if current is None:
            current = _new_question(project.id, target.id, draft_question)
            session.add(current)
            questions[target.id] = current
            continue
        current.text = draft_question.text
        current.reason = draft_question.reason
        current.score = draft_question.score
        current.score_parts = draft_question.score_parts.model_dump()
        current.rank = draft_question.rank
        current.bucket = draft_question.bucket
        current.active = True
        if not current.included_by_user:
            current.included = draft_question.bucket == "ask_first"
    await session.flush()


def _statement_key(category: str, statement: str) -> tuple[str, str]:
    return category, " ".join(statement.casefold().split())


async def save_result(
    session: AsyncSession, project: Project, run: AnalysisRun, result: AnalysisResult
) -> None:
    """Replace earlier unedited results. The caller owns the transaction."""
    if result.state not in (RunState.DONE, RunState.DONE_LIMITED):
        raise EvidenceViolation("unexpected result state")
    for draft in result.items:
        if draft.provenance not in (Provenance.CLIENT_REQUEST, Provenance.DECISION_GRAPH):
            raise EvidenceViolation("the engine cannot speak for the user")
        if result.state == RunState.DONE_LIMITED and draft.status == ItemStatus.CONFIRMED:
            raise EvidenceViolation("limited mode cannot confirm")

    existing = await project_items(session, project.id)
    kept = [item for item in existing if is_edited(item)]
    for item in existing:
        if not is_edited(item):
            await session.delete(item)
    await session.flush()

    used = {item.key for item in kept}
    kept_statements = {_statement_key(item.category, item.statement) for item in kept}
    position = max((item.position for item in kept), default=0)
    rows: dict[str, Item] = {}
    for draft in result.items:
        if draft.status == ItemStatus.MISSING and draft.key in used:
            continue
        if _statement_key(draft.category, draft.statement) in kept_statements:
            continue
        key = draft.key
        while key in used:
            key += "~"
        used.add(key)
        position += 1
        rows[draft.key] = await add_item(
            session, project, draft, position=position, run_id=run.id, key=key
        )

    length = len(project.request_text)
    for conflict in result.conflicts:
        check_spans(conflict.side_a.spans + conflict.side_b.spans, length)
        if target := rows.get(conflict.item_key):
            if target.status == ItemStatus.CONFIRMED:
                raise EvidenceViolation("a conflicting item cannot be confirmed")
            session.add(
                Conflict(
                    project_id=project.id,
                    item_id=target.id,
                    kind=conflict.kind,
                    nature=conflict.nature,
                    explanation=conflict.explanation,
                    found_by=conflict.found_by,
                    side_a=conflict.side_a.model_dump(mode="json"),
                    side_b=conflict.side_b.model_dump(mode="json"),
                )
            )
    for question in result.questions:
        if target := rows.get(question.item_key):
            session.add(_new_question(project.id, target.id, question))
    for blocked in result.blocked:
        session.add(BlockedClaimRow(run_id=run.id, **blocked.model_dump(mode="json")))

    user_type = project.project_type_source == ProjectTypeSource.USER
    if not user_type:
        project.project_type = result.project_type
        project.project_type_source = result.project_type_source
    await session.flush()
    if kept or user_type:
        await sync_discovery(session, project)
    await rag.sync_project_document(session, project)


async def finish_run(session: AsyncSession, run_id: str, state: RunState, **values: object) -> bool:
    """Move an active run to a final state; false if something else already ended it."""
    active = (RunState.QUEUED, RunState.EXTRACTING, RunState.VERIFYING, RunState.DISCOVERING)
    changed = await session.execute(
        update(AnalysisRun)
        .where(AnalysisRun.id == run_id, AnalysisRun.state.in_(active))
        .values(state=state, **values)
    )
    return bool(changed.rowcount)  # type: ignore[attr-defined]
