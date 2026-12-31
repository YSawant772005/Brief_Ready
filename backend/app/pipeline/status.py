"""Step 6: fixed rules decide status, and claims become items. No model is involved."""

from dataclasses import dataclass
from datetime import date
from enum import StrEnum

from rapidfuzz import fuzz

from app.knowledge.graph import Graph
from app.pipeline.conflicts import Outcome, Pair
from app.pipeline.lexicon import VagueHit, date_hint
from app.pipeline.support import quotes_of, uses_outside_words
from app.pipeline.text import contains_term, is_negated, numbers
from app.schemas.enums import (
    BlockedReason,
    Category,
    ConflictNature,
    ItemStatus,
    Modality,
    Provenance,
    SpanRole,
    Support,
    UnclearReason,
)
from app.schemas.pipeline import (
    BlockedClaim,
    ConflictDraft,
    ConflictSide,
    ItemDraft,
    LocatedClaim,
    RawClaim,
    Span,
    SupportVerdict,
)

NEAR_DUPLICATE = 92
REPLY_MARKER = "--- Client reply ---"
_RESOLVABLE_BY_REPLY = frozenset(
    {
        UnclearReason.VAGUE_TERM,
        UnclearReason.TENTATIVE,
        UnclearReason.CONDITIONAL,
        UnclearReason.OPEN_QUESTION,
        UnclearReason.MENTIONED_NOT_RESOLVED,
    }
)
_INFERRED_DECISIONS = {
    Category.TIMELINE: "deadline",
    Category.BUDGET: "budget",
    Category.AUDIENCE: "target_audience",
}
REASON_TEXT = {
    UnclearReason.CONFLICTING: "Two parts of the message disagree about this.",
    UnclearReason.TENSION: "Two things the client asked for pull in different directions.",
    UnclearReason.SCHEDULE_RISK: "The launch date and the content date do not fit together.",
    UnclearReason.TENTATIVE: "The client was not sure about this.",
    UnclearReason.CONDITIONAL: "This depends on something else happening first.",
    UnclearReason.OPEN_QUESTION: "The client asked about this, so it needs an answer.",
    UnclearReason.PARTIAL_SUPPORT: "The quoted words do not fully settle this.",
    UnclearReason.NOT_VERIFIED: "This could not be checked automatically.",
    UnclearReason.MENTIONED_NOT_RESOLVED: "Mentioned in the request, but not settled.",
}
_BLOCKED_TEXT = {
    BlockedReason.QUOTE_NOT_FOUND: "The quoted words are not in the request.",
    BlockedReason.UNSUPPORTED: "The quoted words do not say this.",
}
_MODALITY_REASONS = {
    Modality.TENTATIVE: UnclearReason.TENTATIVE,
    Modality.CONDITIONAL: UnclearReason.CONDITIONAL,
    Modality.QUESTION: UnclearReason.OPEN_QUESTION,
}


class Result(StrEnum):
    BLOCKED = "blocked"
    CONTEXT = "context"
    HISTORY = "history"
    UNCLEAR = "unclear"
    CONFIRMED = "confirmed"


@dataclass(frozen=True)
class Facts:
    located: bool
    modality: Modality
    support: Support
    superseded: bool = False
    in_conflict: bool = False
    vague: bool = False
    words_outside_quote: bool = False


@dataclass(frozen=True)
class Verdict:
    result: Result
    reason: UnclearReason | BlockedReason | None = None


def decide(facts: Facts) -> Verdict:
    """First match wins. The last line is the only route to Confirmed."""
    if not facts.located:
        return Verdict(Result.BLOCKED, BlockedReason.QUOTE_NOT_FOUND)
    if facts.modality is Modality.BACKGROUND:
        return Verdict(Result.CONTEXT)
    if facts.support is Support.UNSUPPORTED:
        return Verdict(Result.BLOCKED, BlockedReason.UNSUPPORTED)
    if facts.superseded:
        return Verdict(Result.HISTORY)
    if facts.in_conflict:
        return Verdict(Result.UNCLEAR, UnclearReason.CONFLICTING)
    if reason := _MODALITY_REASONS.get(facts.modality):
        return Verdict(Result.UNCLEAR, reason)
    if facts.vague:
        return Verdict(Result.UNCLEAR, UnclearReason.VAGUE_TERM)
    if facts.support is Support.PARTIAL:
        return Verdict(Result.UNCLEAR, UnclearReason.PARTIAL_SUPPORT)
    if facts.support is Support.NOT_CHECKED and facts.words_outside_quote:
        return Verdict(Result.UNCLEAR, UnclearReason.NOT_VERIFIED)
    return Verdict(Result.CONFIRMED)


@dataclass(frozen=True)
class Built:
    items: list[ItemDraft]
    conflicts: list[ConflictDraft]
    blocked: list[BlockedClaim]


def blocked_claim(raw: RawClaim, reason: BlockedReason) -> BlockedClaim:
    return BlockedClaim(
        statement=raw.statement,
        claimed_quote=" … ".join(raw.quotes),
        reason_code=reason,
        reason_text=_BLOCKED_TEXT[reason],
    )


def _overlaps(spans: list[Span], start: int, end: int) -> bool:
    return any(s.start < end and start < s.end for s in spans)


def _hits_in(claim: LocatedClaim, hits: list[VagueHit]) -> list[VagueHit]:
    return [
        h
        for h in hits
        if _overlaps(claim.spans, h.start, h.end) and contains_term(claim.raw.statement, h.term)
    ]


def vague_reason_text(hit: VagueHit) -> str:
    return hit.cls.reason.format(term=hit.term)


def _claim_item(
    graph: Graph,
    request_text: str,
    claim: LocatedClaim,
    verdict: Verdict,
    support: Support,
    hits: list[VagueHit],
    received_on: date | None,
) -> ItemDraft:
    raw = claim.raw
    quotes = quotes_of(claim, request_text)
    reason = verdict.reason if isinstance(verdict.reason, UnclearReason) else None
    reason_text = None
    if reason is UnclearReason.VAGUE_TERM:
        reason_text = vague_reason_text(hits[0])
    elif reason:
        reason_text = REASON_TEXT[reason]
    concept = raw.concept_id or _INFERRED_DECISIONS.get(raw.category)
    if concept is None and reason is UnclearReason.VAGUE_TERM:
        concept = hits[0].cls.decision
    decision = graph.decision_of(concept)
    return ItemDraft(
        key=claim.claim_id,
        status=ItemStatus(verdict.result.value),
        category=raw.category,
        provenance=Provenance.CLIENT_REQUEST,
        statement=" … ".join(quotes) if support is Support.PARTIAL else raw.statement.strip(),
        spans=claim.spans,
        modality=raw.modality,
        reason_code=reason,
        reason_text=reason_text,
        concept_id=concept,
        value_type=raw.value_type,
        value_text=raw.value_text,
        date_hint=date_hint(" ".join(quotes), received_on),
        importance=graph.decisions[decision].importance if decision else None,
    )


def _conflict_groups(pairs: list[Pair]) -> list[list[str]]:
    groups: list[set[str]] = []
    for pair in pairs:
        joined = {pair.first, pair.second}
        for group in [g for g in groups if g & joined]:
            joined |= group
            groups.remove(group)
        groups.append(joined)

    def order(cid: str) -> tuple[int, str]:
        tail = cid[1:]
        return (int(tail) if tail.isdigit() else 10**6, cid)

    return [sorted(group, key=order) for group in groups]


def _side(request_text: str, claim: LocatedClaim, role: SpanRole) -> ConflictSide:
    return ConflictSide(
        statement=claim.raw.statement,
        spans=[s.model_copy(update={"role": role}) for s in claim.spans],
    )


def _conflict_items(
    graph: Graph, request_text: str, claims: dict[str, LocatedClaim], pairs: list[Pair]
) -> tuple[list[ItemDraft], list[ConflictDraft]]:
    items: list[ItemDraft] = []
    drafts: list[ConflictDraft] = []
    hard = [p for p in pairs if p.nature is ConflictNature.CONTRADICTION]
    soft = [p for p in pairs if p.nature is not ConflictNature.CONTRADICTION]
    for group in _conflict_groups(hard):
        members = sorted((claims[c] for c in group), key=lambda c: c.spans[0].start)
        first, last = members[0], members[-1]
        key = f"conflict:{first.claim_id}"
        concepts = [m.raw.concept_id for m in members if m.raw.concept_id]
        decision = next((d for c in concepts if (d := graph.decision_of(c))), None)
        category = graph.decisions[decision].category if decision else first.raw.category
        quote_a, quote_b = (" … ".join(quotes_of(c, request_text)) for c in (first, last))
        side_a = _side(request_text, first, SpanRole.CONFLICT_A)
        side_b = _side(request_text, last, SpanRole.CONFLICT_B)
        items.append(
            ItemDraft(
                key=key,
                status=ItemStatus.UNCLEAR,
                category=category,
                provenance=Provenance.CLIENT_REQUEST,
                statement=f'The request says both "{quote_a}" and "{quote_b}".',
                spans=side_a.spans + side_b.spans,
                reason_code=UnclearReason.CONFLICTING,
                reason_text=REASON_TEXT[UnclearReason.CONFLICTING],
                concept_id=decision or (concepts[0] if concepts else None),
                importance=graph.decisions[decision].importance if decision else None,
            )
        )
        for pair in hard:
            if pair.first in set(group):
                drafts.append(
                    ConflictDraft(
                        item_key=key,
                        kind=pair.kind,
                        nature=pair.nature,
                        explanation=pair.explanation,
                        found_by=pair.found_by,
                        side_a=_side(request_text, claims[pair.first], SpanRole.CONFLICT_A),
                        side_b=_side(request_text, claims[pair.second], SpanRole.CONFLICT_B),
                    )
                )
    for pair in soft:
        first, last = claims[pair.first], claims[pair.second]
        schedule = pair.nature is ConflictNature.SCHEDULE_RISK
        key = f"{'risk' if schedule else 'tension'}:{first.claim_id}:{last.claim_id}"
        reason = UnclearReason.SCHEDULE_RISK if schedule else UnclearReason.TENSION
        category = Category.TIMELINE if schedule else first.raw.category
        side_a = _side(request_text, first, SpanRole.CONFLICT_A)
        side_b = _side(request_text, last, SpanRole.CONFLICT_B)
        quote_a = " / ".join(quotes_of(first, request_text))
        quote_b = " / ".join(quotes_of(last, request_text))
        items.append(
            ItemDraft(
                key=key,
                status=ItemStatus.UNCLEAR,
                category=category,
                provenance=Provenance.CLIENT_REQUEST,
                statement=f'The request says both "{quote_a}" and "{quote_b}".',
                spans=side_a.spans + side_b.spans,
                reason_code=reason,
                reason_text=pair.explanation or REASON_TEXT[reason],
                concept_id=None,
                importance=5 if schedule else 3,
            )
        )
        drafts.append(
            ConflictDraft(
                item_key=key,
                kind=pair.kind,
                nature=pair.nature,
                explanation=pair.explanation,
                found_by=pair.found_by,
                side_a=side_a,
                side_b=side_b,
            )
        )
    return items, drafts


def _duplicates(graph: Graph, a: ItemDraft, b: ItemDraft) -> bool:
    if (a.status, a.category, a.modality, a.reason_code) != (
        b.status,
        b.category,
        b.modality,
        b.reason_code,
    ) or a.reason_code is UnclearReason.CONFLICTING:
        return False
    if a.concept_id and b.concept_id:
        if a.concept_id != b.concept_id:
            return False
        same_value = (a.value_text or "").casefold() == (b.value_text or "").casefold()
        if same_value and (a.value_text or a.concept_id in graph.concepts):
            return True
    return (
        fuzz.token_sort_ratio(a.statement.casefold(), b.statement.casefold()) >= NEAR_DUPLICATE
        and numbers(a.statement) == numbers(b.statement)
        and is_negated(a.statement) == is_negated(b.statement)
    )


def merge_duplicates(graph: Graph, items: list[ItemDraft]) -> list[ItemDraft]:
    merged: list[ItemDraft] = []
    for item in items:
        twin = next((m for m in merged if _duplicates(graph, m, item)), None)
        if twin is None:
            merged.append(item)
            continue
        known = {(s.start, s.end, s.role) for s in twin.spans}
        twin.spans = twin.spans + [s for s in item.spans if (s.start, s.end, s.role) not in known]
        twin.replaces_text = twin.replaces_text or item.replaces_text
    return merged


def vague_item(graph: Graph, request_text: str, hit: VagueHit) -> ItemDraft:
    decision = hit.cls.decision
    term = request_text[hit.start : hit.end]
    return ItemDraft(
        key=f"vague:{hit.hit_id}",
        status=ItemStatus.UNCLEAR,
        category=hit.cls.category,
        provenance=Provenance.CLIENT_REQUEST,
        statement=f'"{term}" needs to be made specific.',
        spans=[Span(start=hit.start, end=hit.end)],
        reason_code=UnclearReason.VAGUE_TERM,
        reason_text=vague_reason_text(hit),
        concept_id=decision,
        importance=graph.decisions[decision].importance if decision else None,
    )


def _settled_later_by_reply(
    graph: Graph, request_text: str, items: list[ItemDraft], decision: str | None, pos: int
) -> ItemDraft | None:
    if decision is None or REPLY_MARKER not in request_text[pos:]:
        return None
    for item in items:
        if item.status is not ItemStatus.CONFIRMED or not item.spans:
            continue
        if graph.decision_of(item.concept_id) != decision:
            continue
        start = min(s.start for s in item.spans)
        if start > pos and REPLY_MARKER in request_text[pos:start]:
            return item
    return None


def _resolve_by_reply(graph: Graph, request_text: str, items: list[ItemDraft]) -> list[ItemDraft]:
    """Drop earlier unclear items whose decision was confirmed in a later client reply."""
    if REPLY_MARKER not in request_text:
        return items
    kept: list[ItemDraft] = []
    for item in items:
        if (
            item.status is ItemStatus.UNCLEAR
            and item.reason_code in _RESOLVABLE_BY_REPLY
            and item.spans
        ):
            pos = max(s.end for s in item.spans)
            holder = _settled_later_by_reply(
                graph, request_text, items, graph.decision_of(item.concept_id), pos
            )
            if holder is not None:
                old_words = " … ".join(request_text[s.start : s.end] for s in item.spans)
                if old_words and old_words not in (holder.replaces_text or ""):
                    holder.replaces_text = (
                        f"{holder.replaces_text}; {old_words}"
                        if holder.replaces_text
                        else old_words
                    )
                known = {(s.start, s.end, s.role) for s in holder.spans}
                extra = [
                    s.model_copy(update={"role": SpanRole.REPLACED})
                    for s in item.spans
                    if (s.start, s.end, SpanRole.REPLACED) not in known
                ]
                holder.spans = holder.spans + extra
                continue
        kept.append(item)
    return kept


def cover_vague(
    graph: Graph, request_text: str, items: list[ItemDraft], hits: list[VagueHit]
) -> list[ItemDraft]:
    """Every flagged term ends up in at least one Unclear item about the same decision."""
    added = []
    for hit in hits:
        holder = _settled_later_by_reply(graph, request_text, items, hit.cls.decision, hit.end)
        if holder is not None:
            term = request_text[hit.start : hit.end]
            if term and term not in (holder.replaces_text or ""):
                holder.replaces_text = (
                    f"{holder.replaces_text}; {term}" if holder.replaces_text else term
                )
            known = {(s.start, s.end, s.role) for s in holder.spans}
            if (hit.start, hit.end, SpanRole.REPLACED) not in known:
                holder.spans = holder.spans + [
                    Span(start=hit.start, end=hit.end, role=SpanRole.REPLACED)
                ]
            continue
        covered = any(
            item.status is ItemStatus.UNCLEAR
            and _overlaps(item.spans, hit.start, hit.end)
            and contains_term(item.statement, hit.term)
            and (hit.cls.decision is None or graph.decision_of(item.concept_id) == hit.cls.decision)
            for item in items
        )
        if not covered:
            added.append(vague_item(graph, request_text, hit))
    return items + added


def build_items(
    graph: Graph,
    request_text: str,
    claims: list[LocatedClaim],
    verdicts: dict[str, SupportVerdict],
    outcome: Outcome,
    hits: list[VagueHit],
    received_on: date | None,
) -> Built:
    by_id = {c.claim_id: c for c in claims}
    conflicted = {
        c
        for p in outcome.conflicts
        if p.nature is ConflictNature.CONTRADICTION
        for c in (p.first, p.second)
    }
    items: dict[str, ItemDraft] = {}
    blocked: list[BlockedClaim] = []
    for claim in claims:
        claim_hits = _hits_in(claim, hits)
        support = (
            verdicts[claim.claim_id].support if claim.claim_id in verdicts else Support.NOT_CHECKED
        )
        verdict = decide(
            Facts(
                located=True,
                modality=claim.raw.modality,
                support=support,
                superseded=claim.claim_id in outcome.replaced,
                in_conflict=claim.claim_id in conflicted,
                vague=bool(claim_hits),
                words_outside_quote=uses_outside_words(
                    claim.raw.statement, quotes_of(claim, request_text)
                ),
            )
        )
        if verdict.result is Result.BLOCKED:
            blocked.append(blocked_claim(claim.raw, BlockedReason.UNSUPPORTED))
        elif verdict.result is Result.UNCLEAR and verdict.reason is UnclearReason.CONFLICTING:
            continue
        elif verdict.result in (Result.UNCLEAR, Result.CONFIRMED):
            items[claim.claim_id] = _claim_item(
                graph, request_text, claim, verdict, support, claim_hits, received_on
            )

    conflict_items, drafts = _conflict_items(graph, request_text, by_id, outcome.conflicts)
    items.update({item.key: item for item in conflict_items})

    for older_id, newer_id in outcome.replaced.items():
        final = newer_id
        while final in outcome.replaced:
            final = outcome.replaced[final]
        holder = items.get(final) or next(
            (
                items[d.item_key]
                for d in drafts
                if by_id[final].spans[0].start in {s.start for s in d.side_a.spans + d.side_b.spans}
            ),
            None,
        )
        if holder is None:
            continue
        older = by_id[older_id]
        old_words = " … ".join(quotes_of(older, request_text))
        holder.replaces_text = (
            f"{holder.replaces_text}; {old_words}" if holder.replaces_text else old_words
        )
        holder.spans = holder.spans + [
            s.model_copy(update={"role": SpanRole.REPLACED}) for s in older.spans
        ]

    ordered = sorted(items.values(), key=lambda i: min(s.start for s in i.spans))
    resolved = _resolve_by_reply(graph, request_text, ordered)
    merged = merge_duplicates(graph, resolved)
    covered = cover_vague(graph, request_text, merged, hits)
    return Built(merge_duplicates(graph, covered), drafts, blocked)
