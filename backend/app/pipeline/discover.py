"""Step 7: which decisions are open, mentioned but unsettled, or missing."""

from dataclasses import dataclass

from app.knowledge.graph import Activation, Graph
from app.knowledge.loader import keyword_pattern
from app.pipeline.status import REASON_TEXT
from app.pipeline.text import in_proper_name, sentence_around
from app.schemas.enums import (
    Category,
    ItemStatus,
    Modality,
    ProjectType,
    Provenance,
    SpanRole,
    UnclearReason,
)
from app.schemas.pipeline import ItemDraft, Span

FEATURES_THAT_SETTLE_LIST = 2


@dataclass(frozen=True)
class Discovery:
    activation: Activation
    open_ids: set[str]
    """Active and unsettled, or still unclear. Dismissed decisions are never open."""
    mentioned: list[ItemDraft]
    missing: list[ItemDraft]


def _settled(graph: Graph, confirmed: list[ItemDraft]) -> set[str]:
    settled: set[str] = set()
    for item in confirmed:
        if item.concept_id in graph.decisions:
            settled.add(item.concept_id)
        concept = graph.concepts.get(item.concept_id or "")
        answered = (
            item.value_text
            or item.modality is Modality.NEGATED
            or item.provenance is Provenance.USER_CONFIRMED
        )
        if concept and concept.settles and answered:
            settled.add(concept.settles)
    features = [
        i
        for i in confirmed
        if i.category is Category.FEATURE and i.modality is not Modality.NEGATED
    ]
    if len(features) >= FEATURES_THAT_SETTLE_LIST:
        settled.add("feature_list")
    return settled


def _mention(request_text: str, keywords: tuple[str, ...]) -> tuple[int, int] | None:
    found = [
        match.span()
        for keyword in keywords
        for match in keyword_pattern(keyword).finditer(request_text)
        if not in_proper_name(request_text, *match.span())
    ]
    return min(found) if found else None


def _draft(graph: Graph, decision_id: str, path: list[str]) -> ItemDraft:
    decision = graph.decisions[decision_id]
    return ItemDraft(
        key=f"missing:{decision_id}",
        status=ItemStatus.MISSING,
        category=decision.category,
        provenance=Provenance.DECISION_GRAPH,
        statement=decision.label,
        reason_text=decision.why,
        concept_id=decision_id,
        graph_path=path,
        importance=decision.importance,
    )


def _mentioned_draft(
    graph: Graph, request_text: str, decision_id: str, path: list[str], at: tuple[int, int]
) -> ItemDraft:
    start, end = sentence_around(request_text, *at)
    return _draft(graph, decision_id, path).model_copy(
        update={
            "key": f"mentioned:{decision_id}",
            "status": ItemStatus.UNCLEAR,
            "provenance": Provenance.CLIENT_REQUEST,
            "statement": request_text[start:end],
            "spans": [Span(start=start, end=end, role=SpanRole.MENTION)],
            "reason_code": UnclearReason.MENTIONED_NOT_RESOLVED,
            "reason_text": REASON_TEXT[UnclearReason.MENTIONED_NOT_RESOLVED],
        }
    )


def discover(
    graph: Graph,
    request_text: str,
    project_type: ProjectType,
    items: list[ItemDraft],
    dismissed_keys: frozenset[str] = frozenset(),
    check_mentions: bool = True,
) -> Discovery:
    live = [i for i in items if i.key not in dismissed_keys]
    confirmed = [i for i in live if i.status is ItemStatus.CONFIRMED]
    concepts = [
        i.concept_id for i in confirmed if i.concept_id and i.modality is not Modality.NEGATED
    ]
    activation = graph.activate(project_type, concepts)

    dismissed = {
        d for i in items if i.key in dismissed_keys and (d := graph.decision_of(i.concept_id))
    }
    dismissed |= {
        key.split(":", 1)[1] for key in dismissed_keys if key.startswith(("missing:", "mentioned:"))
    }
    settled = _settled(graph, confirmed)
    pending = {
        d: i.status
        for i in live
        if i.status is not ItemStatus.CONFIRMED and (d := graph.decision_of(i.concept_id))
    }
    open_ids = (set(activation.paths) - settled) | set(pending)
    open_ids -= dismissed

    mentioned: list[ItemDraft] = []
    missing: list[ItemDraft] = []
    for decision_id, path in activation.paths.items():
        if decision_id not in open_ids or decision_id in pending:
            continue
        keywords = graph.decisions[decision_id].keywords
        at = _mention(request_text, keywords) if check_mentions else None
        if at:
            mentioned.append(_mentioned_draft(graph, request_text, decision_id, path, at))
        else:
            missing.append(_draft(graph, decision_id, path))
    missing.sort(key=lambda i: (-(i.importance or 0), i.concept_id or ""))
    return Discovery(activation, open_ids, mentioned, missing)


def with_paths(graph: Graph, items: list[ItemDraft], found: Discovery) -> list[ItemDraft]:
    """Give claim items their place in the graph, so their questions can show it."""
    result = []
    for item in items:
        decision = graph.decision_of(item.concept_id)
        if decision and item.status is ItemStatus.UNCLEAR and not item.graph_path:
            label = graph.decisions[decision].label
            path = found.activation.paths.get(decision, [label])
            item = item.model_copy(update={"graph_path": path})
        result.append(item)
    return result
