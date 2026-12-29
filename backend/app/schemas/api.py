from datetime import date, datetime
from typing import Annotated, Literal

from pydantic import Field, StringConstraints

from app.schemas.enums import (
    BlockedReason,
    Bucket,
    Category,
    ConflictKind,
    ConflictNature,
    ProjectType,
    ProjectTypeSource,
    Provenance,
    RunState,
    SpanRole,
    UnclearReason,
)
from app.schemas.pipeline import ScoreParts, StrictModel

Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
ShortText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]
Note = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]


class ErrorBody(StrictModel):
    code: str
    message: str
    field: str | None = None
    request_id: str


class ErrorResponse(StrictModel):
    error: ErrorBody


class CreateProject(StrictModel):
    request_text: str
    title: Title | None = None
    received_on: date | None = None


class RunError(StrictModel):
    code: str
    message: str


class RunStatus(StrictModel):
    state: RunState
    stage_label: str
    notices: list[str] = Field(default_factory=list)
    limited_reason: str | None = None
    error: RunError | None = None
    can_retry: bool = False


class ProjectCreated(StrictModel):
    project_id: str
    run: RunStatus


class ProjectTypeInfo(StrictModel):
    id: ProjectType
    label: str
    source: ProjectTypeSource


class Summary(StrictModel):
    """Dismissed items are not counted."""

    confirmed: int
    unclear: int
    missing: int
    key_decisions_open: int
    blocked: int


class Evidence(StrictModel):
    start: int
    end: int
    quote: str
    role: SpanRole


class ItemBase(StrictModel):
    id: str
    category: Category
    statement: str
    user_text: str | None
    dismissed: bool
    version: int


class ConfirmedItem(ItemBase):
    provenance: Provenance
    evidence: list[Evidence]
    replaces_text: str | None
    date_hint: str | None
    confirmation_note: str | None
    is_exclusion: bool
    can_reopen: bool
    done: bool


class UnclearItem(ItemBase):
    evidence: list[Evidence]
    reason_code: UnclearReason
    reason_text: str
    date_hint: str | None
    conflict_id: str | None


class MissingItem(ItemBase):
    importance: int
    why: str
    graph_path: list[str]


class ConflictSideView(StrictModel):
    statement: str
    evidence: list[Evidence]


class ConflictView(StrictModel):
    id: str
    item_id: str
    kind: ConflictKind
    nature: ConflictNature
    explanation: str
    side_a: ConflictSideView
    side_b: ConflictSideView


class QuestionView(StrictModel):
    id: str
    item_id: str
    rank: int
    bucket: Bucket
    text: str
    user_text: str | None
    reason: str
    graph_path: list[str]
    score: int
    score_parts: ScoreParts
    included: bool


class BlockedClaimView(StrictModel):
    statement: str
    claimed_quote: str
    reason_code: BlockedReason
    reason_text: str


class ProjectDetail(StrictModel):
    """Item lists are empty until the run finishes. `conflicts` holds open conflicts only."""

    id: str
    title: str
    request_text: str
    received_on: date | None
    notes: str
    created_at: datetime
    expires_at: datetime
    project_type: ProjectTypeInfo
    run: RunStatus
    summary: Summary
    confirmed: list[ConfirmedItem]
    unclear: list[UnclearItem]
    missing: list[MissingItem]
    conflicts: list[ConflictView]
    questions: list[QuestionView]
    blocked_claims: list[BlockedClaimView]


class ProjectListItem(StrictModel):
    id: str
    title: str
    created_at: datetime
    expires_at: datetime
    state: RunState
    summary: Summary


class UpdateProject(StrictModel):
    title: Title | None = None
    notes: Annotated[str, StringConstraints(max_length=5000)] | None = None
    project_type: ProjectType | None = None


class AddItem(StrictModel):
    category: Category
    text: ShortText
    note: Note | None = None


class UpdateItem(StrictModel):
    """Only the fields that were sent are changed. `user_text: null` restores the original."""

    version: int
    user_text: ShortText | None = None
    dismissed: bool | None = None
    done: bool | None = None


class ConfirmItem(StrictModel):
    version: int
    answer: ShortText
    note: Note | None = None


class ReopenItem(StrictModel):
    version: int


class ResolveConflict(StrictModel):
    choice: Literal["kept_a", "kept_b", "other"]
    answer: ShortText | None = None
    note: Note | None = None


class UpdateQuestion(StrictModel):
    """`user_text: null` restores the generated question."""

    user_text: ShortText | None = None
    included: bool | None = None


class ExportResult(StrictModel):
    content: str
    filename: str


class Health(StrictModel):
    status: Literal["ok"]


# Every change endpoint returns the full ProjectDetail, because one change can alter
# the counts, the missing decisions and the ranking at the same time.
