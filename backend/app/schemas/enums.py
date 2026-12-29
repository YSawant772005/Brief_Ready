from enum import StrEnum


class ItemStatus(StrEnum):
    CONFIRMED = "confirmed"
    UNCLEAR = "unclear"
    MISSING = "missing"


class Category(StrEnum):
    """Declaration order is the section order of the brief."""

    GOAL = "goal"
    DELIVERABLE = "deliverable"
    FEATURE = "feature"
    QUALITY = "quality"
    DESIGN = "design"
    CONTENT = "content"
    TIMELINE = "timeline"
    BUDGET = "budget"
    CONSTRAINT = "constraint"
    RESPONSIBILITY = "responsibility"
    AUDIENCE = "audience"
    ACCEPTANCE = "acceptance"


class Modality(StrEnum):
    FIRM = "firm"
    TENTATIVE = "tentative"
    CONDITIONAL = "conditional"
    NEGATED = "negated"
    QUESTION = "question"
    BACKGROUND = "background"


class ValueType(StrEnum):
    COUNT = "count"
    DATE = "date"
    MONEY = "money"
    DURATION = "duration"
    CHOICE = "choice"


class Provenance(StrEnum):
    CLIENT_REQUEST = "client_request"
    DECISION_GRAPH = "decision_graph"
    USER_CONFIRMED = "user_confirmed"
    USER_ADDED = "user_added"


class UnclearReason(StrEnum):
    VAGUE_TERM = "vague_term"
    TENTATIVE = "tentative"
    CONDITIONAL = "conditional"
    OPEN_QUESTION = "open_question"
    CONFLICTING = "conflicting"
    PARTIAL_SUPPORT = "partial_support"
    NOT_VERIFIED = "not_verified"
    MENTIONED_NOT_RESOLVED = "mentioned_not_resolved"
    TENSION = "tension"
    SCHEDULE_RISK = "schedule_risk"


class BlockedReason(StrEnum):
    QUOTE_NOT_FOUND = "quote_not_found"
    UNSUPPORTED = "unsupported"


class Support(StrEnum):
    SUPPORTED = "supported"
    PARTIAL = "partial"
    UNSUPPORTED = "unsupported"
    NOT_CHECKED = "not_checked"


class MatchKind(StrEnum):
    EXACT = "exact"
    TOLERANT = "tolerant"
    NEAR = "near"


class SpanRole(StrEnum):
    SUPPORT = "support"
    CONFLICT_A = "conflict_a"
    CONFLICT_B = "conflict_b"
    REPLACED = "replaced"
    MENTION = "mention"


class ConflictKind(StrEnum):
    VALUE = "value"
    YES_NO = "yes_no"
    INCOMPATIBLE = "incompatible"
    TENSION = "tension"
    SCHEDULE = "schedule"


class ConflictNature(StrEnum):
    """How sure we are. Only CONTRADICTION replaces the claims it is about."""

    CONTRADICTION = "contradiction"
    POSSIBLE_CONTRADICTION = "possible_contradiction"
    SCHEDULE_RISK = "schedule_risk"


class ConflictVerdict(StrEnum):
    CONFLICT = "conflict"
    CHANGE_OF_MIND = "change_of_mind"
    TENSION = "tension"
    SCHEDULE_RISK = "schedule_risk"
    COMPATIBLE = "compatible"


class FoundBy(StrEnum):
    CODE = "code"
    MODEL = "model"
    BOTH = "both"


class RunState(StrEnum):
    QUEUED = "queued"
    EXTRACTING = "extracting"
    VERIFYING = "verifying"
    DISCOVERING = "discovering"
    DONE = "done"
    DONE_LIMITED = "done_limited"
    FAILED = "failed"


ACTIVE_STATES = frozenset(
    {RunState.QUEUED, RunState.EXTRACTING, RunState.VERIFYING, RunState.DISCOVERING}
)


class ProjectType(StrEnum):
    PROJECT = "project"
    WEBSITE = "website"
    ECOMMERCE = "ecommerce"
    WEB_APP = "web_app"
    MOBILE_APP = "mobile_app"
    DESIGN_ONLY = "design_only"


class ProjectTypeSource(StrEnum):
    DETECTED = "detected"
    KEYWORD = "keyword"
    USER = "user"


class Bucket(StrEnum):
    ASK_FIRST = "ask_first"
    ASK_LATER = "ask_later"
