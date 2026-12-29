import uuid
from datetime import UTC, date, datetime
from enum import StrEnum
from typing import Any

from sqlalchemy import (
    JSON,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    String,
    Text,
    TypeDecorator,
    UniqueConstraint,
    text,
)
from sqlalchemy.engine import Dialect
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship

from app.schemas.enums import (
    ACTIVE_STATES,
    BlockedReason,
    Category,
    ItemStatus,
    Provenance,
    RunState,
)


def new_id() -> str:
    return str(uuid.uuid4())


def utcnow() -> datetime:
    return datetime.now(UTC)


class UTCDateTime(TypeDecorator[datetime]):
    """SQLite drops time zones, so values are stored as UTC and tagged again on the way out."""

    impl = DateTime(timezone=True)
    cache_ok = True

    def process_bind_param(self, value: datetime | None, dialect: Dialect) -> datetime | None:
        return None if value is None else value.astimezone(UTC)

    def process_result_value(self, value: datetime | None, dialect: Dialect) -> datetime | None:
        if value is None:
            return None
        return value.replace(tzinfo=UTC) if value.tzinfo is None else value.astimezone(UTC)


def _one_of(column: str, values: type[StrEnum]) -> CheckConstraint:
    allowed = ", ".join(f"'{value}'" for value in values)
    return CheckConstraint(f"{column} IN ({allowed})", name=f"ck_{column}_{values.__name__}")


class Base(DeclarativeBase):
    pass


class Entity(Base):
    __abstract__ = True

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)


def _parent(target: str, *, nullable: bool = False, ondelete: str = "CASCADE") -> Any:
    return mapped_column(
        String(36), ForeignKey(target, ondelete=ondelete), index=True, nullable=nullable
    )


class Workspace(Entity):
    __tablename__ = "workspaces"

    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    last_seen_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)


class Project(Entity):
    __tablename__ = "projects"

    workspace_id: Mapped[str] = _parent("workspaces.id")
    title: Mapped[str] = mapped_column(String(120))
    request_text: Mapped[str] = mapped_column(Text)
    received_on: Mapped[date | None] = mapped_column(Date)
    project_type: Mapped[str] = mapped_column(String(32), default="project")
    project_type_source: Mapped[str] = mapped_column(String(16), default="detected")
    notes: Mapped[str] = mapped_column(Text, default="")
    expires_at: Mapped[datetime] = mapped_column(UTCDateTime, index=True)
    updated_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow, onupdate=utcnow)


_ACTIVE = text("state IN ({})".format(", ".join(f"'{s}'" for s in sorted(ACTIVE_STATES))))


class AnalysisRun(Entity):
    """Outlives its project (without any client text) so that deleting does not reset limits."""

    __tablename__ = "analysis_runs"
    __table_args__ = (
        _one_of("state", RunState),
        Index(
            "uq_active_run",
            "project_id",
            unique=True,
            sqlite_where=_ACTIVE,
            postgresql_where=_ACTIVE,
        ),
        Index("ix_runs_created", "created_at"),
    )

    project_id: Mapped[str | None] = _parent("projects.id", nullable=True, ondelete="SET NULL")
    workspace_id: Mapped[str] = mapped_column(String(36), index=True)
    state: Mapped[str] = mapped_column(String(16), default=RunState.QUEUED)
    limited_reason: Mapped[str | None] = mapped_column(Text)
    notices: Mapped[list[str]] = mapped_column(JSON, default=list)
    error_code: Mapped[str | None] = mapped_column(String(64))
    model: Mapped[str | None] = mapped_column(String(128))
    host: Mapped[str | None] = mapped_column(String(128))
    prompt_versions: Mapped[dict[str, str]] = mapped_column(JSON, default=dict)
    graph_version: Mapped[str] = mapped_column(String(32), default="")
    metrics: Mapped[dict[str, float]] = mapped_column(JSON, default=dict)
    ip_hash: Mapped[str | None] = mapped_column(String(64), index=True)
    reused: Mapped[bool] = mapped_column(default=False)
    heartbeat_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    finished_at: Mapped[datetime | None] = mapped_column(UTCDateTime)


class Item(Entity):
    __tablename__ = "items"
    __table_args__ = (
        UniqueConstraint("project_id", "key", name="uq_item_key"),
        _one_of("status", ItemStatus),
        _one_of("category", Category),
        _one_of("provenance", Provenance),
        CheckConstraint("status <> 'unclear' OR reason_code IS NOT NULL", name="ck_unclear_reason"),
        CheckConstraint(
            "status <> 'missing' OR provenance = 'decision_graph'", name="ck_missing_graph"
        ),
        CheckConstraint(
            "provenance <> 'user_confirmed' OR status = 'confirmed'", name="ck_user_confirmed"
        ),
        CheckConstraint("importance IS NULL OR importance BETWEEN 1 AND 5", name="ck_importance"),
    )

    project_id: Mapped[str] = _parent("projects.id")
    run_id: Mapped[str | None] = _parent("analysis_runs.id", nullable=True, ondelete="SET NULL")
    key: Mapped[str] = mapped_column(String(200))
    status: Mapped[str] = mapped_column(String(16))
    category: Mapped[str] = mapped_column(String(32))
    provenance: Mapped[str] = mapped_column(String(32))
    statement: Mapped[str] = mapped_column(Text)
    user_text: Mapped[str | None] = mapped_column(Text)
    modality: Mapped[str | None] = mapped_column(String(16))
    reason_code: Mapped[str | None] = mapped_column(String(32))
    reason_text: Mapped[str | None] = mapped_column(Text)
    concept_id: Mapped[str | None] = mapped_column(String(100))
    value_type: Mapped[str | None] = mapped_column(String(16))
    value_text: Mapped[str | None] = mapped_column(Text)
    date_hint: Mapped[str | None] = mapped_column(Text)
    replaces_text: Mapped[str | None] = mapped_column(Text)
    graph_path: Mapped[list[str]] = mapped_column(JSON, default=list)
    importance: Mapped[int | None]
    confirmation_note: Mapped[str | None] = mapped_column(Text)
    answer: Mapped[str | None] = mapped_column(Text)
    original_status: Mapped[str | None] = mapped_column(String(16))
    original_provenance: Mapped[str | None] = mapped_column(String(32))
    original_user_text: Mapped[str | None] = mapped_column(Text)
    original_modality: Mapped[str | None] = mapped_column(String(16))
    dismissed: Mapped[bool] = mapped_column(default=False)
    done: Mapped[bool] = mapped_column(default=False)
    position: Mapped[int] = mapped_column(default=0)
    version: Mapped[int] = mapped_column(default=1)

    spans: Mapped[list["EvidenceSpan"]] = relationship(
        cascade="all, delete-orphan",
        passive_deletes=True,
        order_by="EvidenceSpan.start_pos",
        lazy="selectin",
    )


class EvidenceSpan(Entity):
    __tablename__ = "evidence_spans"
    __table_args__ = (CheckConstraint("start_pos >= 0 AND end_pos > start_pos", name="ck_span"),)

    item_id: Mapped[str] = _parent("items.id")
    start_pos: Mapped[int]
    end_pos: Mapped[int]
    match_kind: Mapped[str] = mapped_column(String(16))
    role: Mapped[str] = mapped_column(String(16))


class Conflict(Entity):
    __tablename__ = "conflicts"

    project_id: Mapped[str] = _parent("projects.id")
    item_id: Mapped[str] = _parent("items.id")
    kind: Mapped[str] = mapped_column(String(16))
    nature: Mapped[str] = mapped_column(String(24))
    explanation: Mapped[str] = mapped_column(Text)
    found_by: Mapped[str] = mapped_column(String(8))
    state: Mapped[str] = mapped_column(String(10), default="open")
    resolution: Mapped[str | None] = mapped_column(String(8))
    side_a: Mapped[dict[str, Any]] = mapped_column(JSON)
    side_b: Mapped[dict[str, Any]] = mapped_column(JSON)


class Question(Entity):
    """`active` is false when the latest ranking no longer asks it; user edits are kept."""

    __tablename__ = "questions"

    project_id: Mapped[str] = _parent("projects.id")
    item_id: Mapped[str] = _parent("items.id")
    text: Mapped[str] = mapped_column(Text)
    user_text: Mapped[str | None] = mapped_column(Text)
    reason: Mapped[str] = mapped_column(Text)
    score: Mapped[int]
    score_parts: Mapped[dict[str, int]] = mapped_column(JSON)
    rank: Mapped[int]
    bucket: Mapped[str] = mapped_column(String(16))
    included: Mapped[bool]
    included_by_user: Mapped[bool] = mapped_column(default=False)
    active: Mapped[bool] = mapped_column(default=True)


class BlockedClaimRow(Entity):
    __tablename__ = "blocked_claims"
    __table_args__ = (_one_of("reason_code", BlockedReason),)

    run_id: Mapped[str] = _parent("analysis_runs.id")
    statement: Mapped[str] = mapped_column(Text)
    claimed_quote: Mapped[str] = mapped_column(Text)
    reason_code: Mapped[str] = mapped_column(String(32))
    reason_text: Mapped[str] = mapped_column(Text)


class SampleResult(Base):
    """Cached engine output for the built-in sample texts only, never for user text."""

    __tablename__ = "sample_results"

    sample_id: Mapped[str] = mapped_column(String(32), primary_key=True)
    cache_key: Mapped[str] = mapped_column(String(64))
    result: Mapped[dict[str, Any]] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)
