"""Step 8: score, order and word the questions."""

from dataclasses import dataclass

from app.knowledge.graph import Graph
from app.pipeline.discover import Discovery
from app.pipeline.lexicon import VagueHit, find_vague
from app.pipeline.text import contains_term
from app.schemas.enums import Bucket, Category, ItemStatus, SpanRole, UnclearReason
from app.schemas.pipeline import ItemDraft, QuestionDraft, ScoreParts

WAITING_CAP = 4
UNCLEAR_IMPORTANCE = 2
ASK_FIRST = 5
PER_CATEGORY = 2
REPLY_MARKER = "--- Client reply ---"
REPLY_BONUS = 4
CONTENT_PAIR = ("text_owner", "image_owner")
CONTENT_PAIR_QUESTION = "Who will write the text and supply the photos and images?"


@dataclass(frozen=True)
class _Candidate:
    item: ItemDraft
    text: str
    reason: str
    parts: ScoreParts
    score: int
    waiting: int
    tie: str
    category: Category


def _quote(request_text: str, item: ItemDraft, roles: tuple[SpanRole, ...]) -> str:
    return " … ".join(request_text[s.start : s.end] for s in item.spans if s.role in roles)


def _vague_hit(item: ItemDraft, hits: list[VagueHit]) -> VagueHit | None:
    inside = [h for h in hits if any(s.start < h.end and h.start < s.end for s in item.spans)]
    named = [h for h in inside if contains_term(item.statement, h.term)]
    return next(iter(named or inside), None)


def _question_text(
    graph: Graph,
    request_text: str,
    item: ItemDraft,
    hits: list[VagueHit],
    *,
    from_reply: bool = False,
) -> str:
    decision = graph.decisions.get(graph.decision_of(item.concept_id) or "")
    if item.status is ItemStatus.MISSING:
        return decision.question if decision else f"Could you tell me about: {item.statement}?"
    quote = _quote(request_text, item, (SpanRole.SUPPORT, SpanRole.MENTION)) or item.statement
    reason = item.reason_code
    lead = "In your reply you mentioned" if from_reply else "You mentioned"
    if reason is UnclearReason.TENSION:
        a = _quote(request_text, item, (SpanRole.CONFLICT_A,))
        b = _quote(request_text, item, (SpanRole.CONFLICT_B,))
        return (
            f'You mentioned both "{a}" and "{b}". '
            "Which matters more if they pull in different directions?"
        )
    if reason is UnclearReason.SCHEDULE_RISK:
        a = _quote(request_text, item, (SpanRole.CONFLICT_A,))
        b = _quote(request_text, item, (SpanRole.CONFLICT_B,))
        return (
            f'You mentioned "{a}" and "{b}". '
            "Should the launch move, or can the other part come earlier?"
        )
    if reason is UnclearReason.CONFLICTING:
        a = _quote(request_text, item, (SpanRole.CONFLICT_A,))
        b = _quote(request_text, item, (SpanRole.CONFLICT_B,))
        if a and b:
            return f'You mentioned both "{a}" and "{b}". Which is right?'
    if reason is UnclearReason.VAGUE_TERM and (hit := _vague_hit(item, hits)):
        return f'{lead} "{request_text[hit.start : hit.end]}". {hit.cls.follow_up}'
    if reason is UnclearReason.TENTATIVE:
        return f'{lead} "{quote}". Should this be part of the project now, later, or not at all?'
    if reason is UnclearReason.CONDITIONAL:
        said = "In your reply you said" if from_reply else "You said"
        return f'{said} "{quote}". What needs to happen for this to go ahead?'
    if reason is UnclearReason.OPEN_QUESTION:
        asked = "In your reply you asked" if from_reply else "You asked"
        return f'{asked} "{quote}". Would you like this included?'
    if reason is UnclearReason.MENTIONED_NOT_RESOLVED and decision:
        return f'{lead} "{quote}". {decision.question}'
    return f'{lead} "{quote}". Could you tell me more about what you need here?'


def _reason(
    graph: Graph,
    item: ItemDraft,
    found: Discovery,
    waiting: int,
    *,
    from_reply: bool = False,
) -> str:
    decision = graph.decision_of(item.concept_id)
    concept = found.activation.triggered_by.get(decision or "")
    if item.status is ItemStatus.MISSING or item.reason_code is None:
        if concept:
            if from_reply:
                cause = (
                    "From the client's latest reply: asked because they mentioned "
                    f"{graph.concepts[concept].label}."
                )
            else:
                cause = f"Asked because the client wants {graph.concepts[concept].label}."
        else:
            cause = item.reason_text or "This has not been stated."
    else:
        base = item.reason_text or "This is not settled yet."
        cause = f"From the client's latest reply: {base}" if from_reply else base
    if waiting == 1:
        return f"{cause} 1 other decision waits on this."
    if waiting > 1:
        return f"{cause} {waiting} other decisions wait on this."
    return cause


def _is_from_latest_reply(
    graph: Graph,
    item: ItemDraft,
    found: Discovery,
    latest_reply: int,
    reply_concepts: set[str],
) -> bool:
    if latest_reply < 0:
        return False
    if any(s.start >= latest_reply and s.role is not SpanRole.REPLACED for s in item.spans):
        return True
    if item.status is ItemStatus.MISSING:
        decision = graph.decision_of(item.concept_id)
        concept = found.activation.triggered_by.get(decision or "")
        return bool(concept and concept in reply_concepts)
    return False


def _candidate(
    graph: Graph,
    request_text: str,
    item: ItemDraft,
    found: Discovery,
    hits: list[VagueHit],
    *,
    from_reply: bool = False,
) -> _Candidate:
    decision = graph.decisions.get(graph.decision_of(item.concept_id) or "")
    importance = decision.importance if decision else item.importance or UNCLEAR_IMPORTANCE
    waiting = graph.waiting(decision.id, found.open_ids) if decision else 0
    bonus = 0
    if item.status is ItemStatus.UNCLEAR:
        if item.reason_code in (UnclearReason.CONFLICTING, UnclearReason.SCHEDULE_RISK):
            bonus = 4
        else:
            bonus = 2
    if from_reply:
        bonus += REPLY_BONUS
    parts = ScoreParts(importance=importance, waiting=min(waiting, WAITING_CAP), bonus=bonus)
    return _Candidate(
        item=item,
        text=_question_text(graph, request_text, item, hits, from_reply=from_reply),
        reason=_reason(graph, item, found, waiting, from_reply=from_reply),
        parts=parts,
        score=3 * importance + 2 * parts.waiting + bonus,
        waiting=waiting,
        tie=decision.id if decision else item.key,
        category=decision.category if decision else item.category,
    )


def _combine_content(candidates: list[_Candidate]) -> list[_Candidate]:
    missing = {
        c.tie: c
        for c in candidates
        if c.item.status is ItemStatus.MISSING and c.tie in CONTENT_PAIR
    }
    if len(missing) < 2:
        return candidates
    text_owner, image_owner = (missing[d] for d in CONTENT_PAIR)
    return [
        _Candidate(**{**vars(c), "text": CONTENT_PAIR_QUESTION}) if c is text_owner else c
        for c in candidates
        if c is not image_owner
    ]


def rank_questions(
    graph: Graph,
    request_text: str,
    items: list[ItemDraft],
    found: Discovery,
    dismissed_keys: frozenset[str] = frozenset(),
) -> list[QuestionDraft]:
    hits = find_vague(request_text)
    # An issue item covering two quotes already asks about any vague word inside them.
    issue_spans = [
        (s.start, s.end)
        for i in items
        if i.reason_code in (UnclearReason.TENSION, UnclearReason.SCHEDULE_RISK)
        for s in i.spans
    ]
    latest_reply = request_text.rfind(REPLY_MARKER)
    reply_concepts = (
        {
            item.concept_id
            for item in items
            if item.status is ItemStatus.CONFIRMED
            and item.concept_id
            and any(s.start >= latest_reply and s.role is not SpanRole.REPLACED for s in item.spans)
        }
        if latest_reply >= 0
        else set()
    )
    candidates = [
        _candidate(
            graph,
            request_text,
            item,
            found,
            hits,
            from_reply=_is_from_latest_reply(graph, item, found, latest_reply, reply_concepts),
        )
        for item in items
        if item.status is not ItemStatus.CONFIRMED
        and item.key not in dismissed_keys
        and (
            item.status is ItemStatus.UNCLEAR
            or graph.decision_of(item.concept_id) in found.open_ids
        )
        and not (
            item.reason_code is UnclearReason.VAGUE_TERM
            and any(any(s.start < e and b < s.end for s in item.spans) for b, e in issue_spans)
        )
    ]
    candidates = _combine_content(candidates)
    candidates.sort(key=lambda c: (-c.score, -c.waiting, c.tie, c.item.key))

    # Several vague words about one decision (or identical question wording) make one question.
    asked_vague: set[str] = set()
    asked_text: set[str] = set()
    unique = []
    for c in candidates:
        norm = " ".join(c.text.casefold().split())
        if norm in asked_text:
            continue
        if c.item.reason_code is UnclearReason.VAGUE_TERM and c.tie != c.item.key:
            if c.tie in asked_vague:
                continue
            asked_vague.add(c.tie)
        asked_text.add(norm)
        unique.append(c)

    first: list[_Candidate] = []
    later: list[_Candidate] = []
    per_category: dict[Category, int] = {}
    for c in unique:
        if len(first) < ASK_FIRST and per_category.get(c.category, 0) < PER_CATEGORY:
            first.append(c)
            per_category[c.category] = per_category.get(c.category, 0) + 1
        else:
            later.append(c)
    return [
        QuestionDraft(
            item_key=c.item.key,
            text=c.text,
            reason=c.reason,
            score=c.score,
            score_parts=c.parts,
            rank=rank,
            bucket=Bucket.ASK_FIRST if rank <= len(first) else Bucket.ASK_LATER,
        )
        for rank, c in enumerate(first + later, start=1)
    ]
