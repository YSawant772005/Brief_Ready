"""Contracts between pipeline steps, and between the pipeline and the services.

Positions are Unicode code points into the stored request text: start included, end excluded.
"""

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.enums import (
    BlockedReason,
    Bucket,
    Category,
    ConflictKind,
    ConflictNature,
    FoundBy,
    ItemStatus,
    MatchKind,
    Modality,
    ProjectType,
    ProjectTypeSource,
    Provenance,
    RunState,
    SpanRole,
    Support,
    UnclearReason,
    ValueType,
)


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class RawClaim(StrictModel):
    """Untrusted model output. It has no status field on purpose: rules decide status."""

    category: Category
    statement: str
    quotes: list[str]
    modality: Modality
    concept_id: str | None
    value_type: ValueType | None
    value_text: str | None


class Span(StrictModel):
    start: int = Field(ge=0)
    end: int = Field(gt=0)
    match_kind: MatchKind = MatchKind.EXACT
    role: SpanRole = SpanRole.SUPPORT


class LocatedClaim(StrictModel):
    claim_id: str
    raw: RawClaim
    spans: list[Span] = Field(min_length=1)


class SupportVerdict(StrictModel):
    claim_id: str
    support: Support
    reason: str = ""


class ItemDraft(StrictModel):
    """`key` links items, conflicts and questions until the database assigns ids."""

    key: str
    status: ItemStatus
    category: Category
    provenance: Provenance
    statement: str
    spans: list[Span] = Field(default_factory=list)
    modality: Modality | None = None
    reason_code: UnclearReason | None = None
    reason_text: str | None = None
    concept_id: str | None = None
    value_type: ValueType | None = None
    value_text: str | None = None
    date_hint: str | None = None
    replaces_text: str | None = None
    graph_path: list[str] = Field(default_factory=list)
    importance: int | None = None


class ConflictSide(StrictModel):
    statement: str
    spans: list[Span]


class ConflictDraft(StrictModel):
    item_key: str
    kind: ConflictKind
    nature: ConflictNature
    explanation: str
    found_by: FoundBy
    side_a: ConflictSide
    side_b: ConflictSide


class ScoreParts(StrictModel):
    importance: int
    waiting: int
    bonus: int


class QuestionDraft(StrictModel):
    item_key: str
    text: str
    reason: str
    score: int
    score_parts: ScoreParts
    rank: int
    bucket: Bucket


class BlockedClaim(StrictModel):
    statement: str
    claimed_quote: str
    reason_code: BlockedReason
    reason_text: str


class RunMeta(StrictModel):
    model: str | None = None
    host: str | None = None
    prompt_versions: dict[str, str] = Field(default_factory=dict)
    graph_version: str = ""
    metrics: dict[str, float] = Field(default_factory=dict)


class AnalysisResult(StrictModel):
    """`state` is DONE or DONE_LIMITED. A limited result never contains a Confirmed item."""

    state: RunState
    limited_reason: str | None = None
    notices: list[str] = Field(default_factory=list)
    project_type: ProjectType
    project_type_source: ProjectTypeSource
    items: list[ItemDraft]
    conflicts: list[ConflictDraft] = Field(default_factory=list)
    questions: list[QuestionDraft] = Field(default_factory=list)
    blocked: list[BlockedClaim] = Field(default_factory=list)
    meta: RunMeta = Field(default_factory=RunMeta)


class RediscoverResult(StrictModel):
    """Missing items and questions rebuilt without a model call after the user changes something."""

    missing: list[ItemDraft]
    questions: list[QuestionDraft]


# Entry points implemented in app/pipeline/runner.py:
#
#   async def analyse(
#       request_text: str,
#       received_on: date | None,
#       on_stage: Callable[[RunState], Awaitable[None]],
#   ) -> AnalysisResult
#
#   def rediscover(
#       request_text: str,
#       project_type: ProjectType,
#       kept_items: list[ItemDraft],      # every item that is not an untouched Missing one,
#   ) -> RediscoverResult                 # including dismissed ones, so they are not asked again
