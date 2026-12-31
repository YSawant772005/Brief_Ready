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


class AddClientReply(StrictModel):
    reply_text: str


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


class RagDocumentView(StrictModel):
    id: str
    title: str
    source_type: Literal["upload", "note", "project"]
    project_id: str | None = None
    chunk_count: int
    char_count: int
    preview: str
    created_at: datetime
    updated_at: datetime


class CreateRagDocument(StrictModel):
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=200)]
    content: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=10, max_length=40000)
    ]
    source_type: Literal["upload", "note"] = "note"


class RagCitationView(StrictModel):
    chunk_id: str
    document_id: str
    document_title: str
    source_type: Literal["upload", "note", "project"]
    project_id: str | None = None
    chunk_index: int
    score: float
    excerpt: str


class RagQueryRequest(StrictModel):
    query: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=1000)]
    project_id: str | None = None
    top_k: int = Field(default=5, ge=1, le=10)
    mode: Literal["ai", "fast"] = "ai"


class RagAnswerView(StrictModel):
    query: str
    answer: str
    suggested_client_reply: str | None = None
    confidence: Literal["high", "medium", "low"]
    grounded: bool
    used_llm: bool
    cached: bool = False
    model: str | None = None
    citations: list[RagCitationView] = Field(default_factory=list)


class RagCostStats(StrictModel):
    llm_calls_saved: int = 0
    rag_cache_hits: int = 0
    support_auto_verified: int = 0
    conflict_calls_skipped: int = 0
    delta_reply_runs: int = 0


class RagOverviewView(StrictModel):
    documents: list[RagDocumentView]
    total_documents: int
    total_chunks: int
    cost_stats: RagCostStats = Field(default_factory=RagCostStats)


MarketRegion = Literal["india", "global", "us", "uk", "eu"]
ExperienceTier = Literal["junior", "mid", "senior", "agency"]


class WorkspaceProfileView(StrictModel):
    freelancer_name: str = ""
    studio_name: str = ""
    contact_email: str = ""
    default_region: MarketRegion = "india"
    default_tier: ExperienceTier = "mid"
    custom_hourly_rate: int | None = None
    payment_terms: str = "40% upfront, 30% midpoint review, 30% on launch"
    quote_validity_days: int = 14


class UpdateWorkspaceProfile(StrictModel):
    freelancer_name: (
        Annotated[str, StringConstraints(strip_whitespace=True, max_length=120)] | None
    ) = None
    studio_name: Annotated[str, StringConstraints(strip_whitespace=True, max_length=120)] | None = (
        None
    )
    contact_email: (
        Annotated[str, StringConstraints(strip_whitespace=True, max_length=160)] | None
    ) = None
    default_region: MarketRegion | None = None
    default_tier: ExperienceTier | None = None
    custom_hourly_rate: int | None = Field(default=None, ge=10, le=500000)
    clear_hourly_rate: bool = False
    payment_terms: (
        Annotated[str, StringConstraints(strip_whitespace=True, max_length=240)] | None
    ) = None
    quote_validity_days: int | None = Field(default=None, ge=1, le=180)


class EstimateRequest(StrictModel):
    region: MarketRegion | None = None
    tier: ExperienceTier | None = None
    hourly_rate_override: int | None = Field(default=None, ge=10, le=500000)
    include_rush: bool | None = None


class PriceLineItem(StrictModel):
    id: str
    label: str
    category: str
    source: Literal["base", "feature_driver", "confirmed", "rush"]
    hours_min: int
    hours_max: int
    amount_min: int
    amount_max: int
    note: str


class BudgetComparison(StrictModel):
    client_budget_raw: str
    client_budget_amount: int
    currency: str
    currency_symbol: str
    status: Literal["healthy", "tight", "under_budget", "generous"]
    verdict: str
    suggested_reply: str


class MarketEstimateView(StrictModel):
    project_id: str
    project_type_label: str
    region: MarketRegion
    region_label: str
    currency: str
    currency_symbol: str
    tier: ExperienceTier
    tier_label: str
    hourly_rate: int
    floor_price: int
    recommended_price: int
    ceiling_price: int
    total_hours_min: int
    total_hours_max: int
    estimated_weeks_min: float
    estimated_weeks_max: float
    confidence_score: int
    uncertainty_pct: int
    rush_detected: bool
    rush_applied: bool
    rush_reason: str | None = None
    line_items: list[PriceLineItem]
    unpriced_risks: list[str]
    budget_comparison: BudgetComparison | None = None
    rag_precedents: list[RagCitationView] = Field(default_factory=list)


class DocumentRequirementView(StrictModel):
    id: str
    text: str
    provenance_label: str | None = None
    quotes: list[str] = Field(default_factory=list)
    confirmation_note: str | None = None
    done: bool = False


class DocumentSectionView(StrictModel):
    id: str
    title: str
    items: list[DocumentRequirementView]


class DocumentOpenItemView(StrictModel):
    id: str
    kind: Literal["conflict", "unclear", "missing"]
    statement: str
    reason: str


class FinalDocumentRequest(StrictModel):
    include_pricing: bool = False
    include_quotes: bool = True
    include_open_items: bool = True
    include_signoff: bool = True
    freelancer_name: str | None = None
    studio_name: str | None = None
    contact_email: str | None = None
    client_name: str | None = None
    payment_terms: str | None = None
    quote_validity_days: int | None = Field(default=None, ge=1, le=180)
    custom_price_override: int | None = Field(default=None, ge=0, le=50000000)
    region: MarketRegion | None = None
    tier: ExperienceTier | None = None
    hourly_rate_override: int | None = Field(default=None, ge=10, le=500000)
    include_rush: bool | None = None


class FinalDocumentView(StrictModel):
    project_id: str
    document_id: str
    generated_at: datetime
    title: str
    project_type_label: str
    readiness_pct: int
    confirmed_count: int
    open_count: int
    freelancer_name: str
    studio_name: str
    contact_email: str
    client_name: str
    payment_terms: str
    quote_validity_days: int
    include_pricing: bool
    include_quotes: bool
    include_open_items: bool
    include_signoff: bool
    quoted_price: int | None = None
    executive_summary: str
    sections: list[DocumentSectionView]
    exclusions: list[DocumentRequirementView]
    timeline_and_responsibilities: list[DocumentRequirementView]
    acceptance_criteria: list[DocumentRequirementView]
    open_items: list[DocumentOpenItemView]
    questions: list[str]
    estimate: MarketEstimateView | None = None
    markdown: str
    html: str
    filename_base: str


# Every change endpoint returns the full ProjectDetail, because one change can alter
# the counts, the missing decisions and the ranking at the same time.
