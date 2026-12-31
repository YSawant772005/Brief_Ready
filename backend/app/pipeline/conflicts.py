"""Step 5: contradictions, possible contradictions, tensions and schedule risks.

Only CONTRADICTION replaces the claims it is about. The other natures add one extra
Unclear item while the underlying claims keep their own status.
"""

import json
import re
from dataclasses import dataclass
from itertools import combinations

from app.knowledge.graph import Graph
from app.llm.client import Completion, StructuredModel
from app.llm.prompts import load_prompt
from app.llm.schemas import ConflictOutput
from app.pipeline.support import quotes_of
from app.pipeline.text import numbers, sentence_around
from app.schemas.enums import (
    Category,
    ConflictKind,
    ConflictNature,
    ConflictVerdict,
    FoundBy,
    Modality,
    ValueType,
)
from app.schemas.pipeline import LocatedClaim

CUES = re.compile(
    r"\b(?:actually|instead|on second thought|scratch that|change of plan|no longer"
    r"|forget the|rather than)\b",
    re.IGNORECASE,
)
_COMPARED_VALUES = {ValueType.COUNT, ValueType.DATE, ValueType.MONEY, ValueType.DURATION}

_DURATION = re.compile(
    r"(\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty"
    r"|half an?|a)\s+(?:more\s+)?(days?|weeks?|months?)\b",
    re.IGNORECASE,
)
_WORD_NUM = {
    "one": 1,
    "two": 2,
    "three": 3,
    "four": 4,
    "five": 5,
    "six": 6,
    "seven": 7,
    "eight": 8,
    "nine": 9,
    "ten": 10,
    "eleven": 11,
    "twelve": 12,
    "fifteen": 15,
    "twenty": 20,
    "thirty": 30,
    "a": 1,
    "an": 1,
}
_DEPENDENCY = re.compile(
    r"\b(?:content|copy|text|photos?|images?|pictures?|assets?|approval|sign-?off|logo|"
    r"materials?|details? from)\b",
    re.IGNORECASE,
)
_DEADLINE = re.compile(
    r"\b(?:launch|deliver\w*|deadline|go[- ]live|live by|ready by)\b", re.IGNORECASE
)
_CONTRAST_OR_TENSION = re.compile(
    r"\b(?:but|however|yet|although|though|except|instead|cheap|tight\s+budget|"
    r"minimal|simple|feature[- ]rich|complex|urgent|fast|enterprise)\b",
    re.IGNORECASE,
)


@dataclass(frozen=True)
class Pair:
    first: str
    second: str
    kind: ConflictKind
    nature: ConflictNature
    found_by: FoundBy
    explanation: str


@dataclass(frozen=True)
class Outcome:
    conflicts: list[Pair]
    replaced: dict[str, str]
    """Older claim id to the claim id that replaced it."""


def needs_conflict_llm(
    graph: Graph,
    request_text: str,
    claims: list[LocatedClaim],
    suspected: list[Pair],
) -> bool:
    """Smart Knowledge Graph gate: skip conflict LLM when claims are clearly orthogonal."""
    if len(claims) < 2:
        return False
    if suspected or "--- Client reply ---" in request_text:
        return True
    if CUES.search(request_text) or _CONTRAST_OR_TENSION.search(request_text):
        return True
    categories = [c.raw.category for c in claims]
    if len(set(categories)) < len(categories):
        return True
    if any(c.raw.modality is Modality.NEGATED for c in claims):
        return True
    has_timeline = Category.TIMELINE in categories
    has_dep_cat = bool(
        {Category.CONTENT, Category.RESPONSIBILITY, Category.CONSTRAINT} & set(categories)
    )
    if has_timeline and has_dep_cat:
        return True
    subjects = [
        subj for c in claims if (subj := graph.decision_of(c.raw.concept_id) or c.raw.concept_id)
    ]
    return len(set(subjects)) < len(subjects)


def duration_days(text: str) -> float | None:
    """Days named in a phrase such as '10 days', 'two weeks', 'a month', or None."""
    match = _DURATION.search(text)
    if not match:
        return None
    raw = match.group(1).lower()
    count = float(raw) if raw.isdigit() else float(_WORD_NUM.get(raw, 0))
    if raw in ("half a", "half an"):
        count = 0.5
    unit = match.group(2).lower()
    factor = 7.0 if unit.startswith("week") else 30.0 if unit.startswith("month") else 1.0
    return count * factor


def _value(text: str) -> object:
    return frozenset(numbers(text)) or " ".join(text.casefold().split())


def _pair_kind(graph: Graph, a: LocatedClaim, b: LocatedClaim) -> ConflictKind | None:
    x, y = a.raw, b.raw
    for one, other in ((x, y), (y, x)):
        if (
            frozenset((one.concept_id, other.concept_id)) in graph.incompatible
            and other.modality is Modality.FIRM
            and one.modality in (Modality.FIRM, Modality.NEGATED)
            and one.concept_id == "no_backend"
        ):
            return ConflictKind.INCOMPATIBLE
    subject_x = graph.decision_of(x.concept_id) or x.concept_id
    subject_y = graph.decision_of(y.concept_id) or y.concept_id
    if subject_x is None or subject_x != subject_y:
        return None
    modalities = {x.modality, y.modality}
    if modalities == {Modality.FIRM, Modality.NEGATED}:
        return ConflictKind.YES_NO
    if (
        modalities == {Modality.FIRM}
        and x.value_type in _COMPARED_VALUES
        and x.value_type == y.value_type
        and x.value_text
        and y.value_text
        and _value(x.value_text) != _value(y.value_text)
    ):
        return ConflictKind.VALUE
    return None


def _schedule_code_pairs(claims: list[LocatedClaim], request_text: str) -> list[Pair]:
    """Launch or deadline earlier than the content it depends on, when both durations are clear."""
    launches: list[tuple[LocatedClaim, float]] = []
    dependencies: list[tuple[LocatedClaim, float]] = []
    for c in claims:
        r = c.raw
        if r.modality not in (Modality.FIRM, Modality.TENTATIVE):
            continue
        text = f"{r.statement} {' '.join(quotes_of(c, request_text))} {r.value_text or ''}"
        days = duration_days(text)
        if days is None:
            continue
        is_deadline = (r.concept_id == "deadline" or bool(_DEADLINE.search(text))) and not (
            _DEPENDENCY.search(r.statement) and not _DEADLINE.search(r.statement)
        )
        is_dep = (
            r.category
            in (Category.CONTENT, Category.TIMELINE, Category.RESPONSIBILITY, Category.CONSTRAINT)
            and bool(_DEPENDENCY.search(text))
            and not is_deadline
        )
        if is_deadline:
            launches.append((c, days))
        elif is_dep:
            dependencies.append((c, days))
    pairs: list[Pair] = []
    for launch, ldays in launches:
        for dep, ddays in dependencies:
            if dep.claim_id == launch.claim_id or ddays <= ldays:
                continue
            pairs.append(
                Pair(
                    launch.claim_id,
                    dep.claim_id,
                    ConflictKind.SCHEDULE,
                    ConflictNature.SCHEDULE_RISK,
                    FoundBy.CODE,
                    "The launch is planned before the content arrives, so one of the two "
                    "dates probably has to move.",
                )
            )
    return pairs


def code_pairs(graph: Graph, claims: list[LocatedClaim], request_text: str = "") -> list[Pair]:
    pairs = []
    for a, b in combinations(claims, 2):
        if Modality.BACKGROUND in (a.raw.modality, b.raw.modality):
            continue
        if kind := _pair_kind(graph, a, b):
            nature = (
                ConflictNature.POSSIBLE_CONTRADICTION
                if kind is ConflictKind.INCOMPATIBLE
                else ConflictNature.CONTRADICTION
            )
            explanation = (
                "These two lines pull in different directions and may not both fit."
                if nature is ConflictNature.POSSIBLE_CONTRADICTION
                else "Two parts of the message give different answers for the same thing."
            )
            pairs.append(Pair(a.claim_id, b.claim_id, kind, nature, FoundBy.CODE, explanation))
    if request_text:
        known = {frozenset((p.first, p.second)) for p in pairs}
        for pair in _schedule_code_pairs(claims, request_text):
            if frozenset((pair.first, pair.second)) not in known:
                pairs.append(pair)
    return pairs


async def review_conflicts(
    llm: StructuredModel, request_text: str, claims: list[LocatedClaim], pairs: list[Pair]
) -> Completion:
    payload = {
        "claims": [
            {
                "claim_id": c.claim_id,
                "statement": c.raw.statement,
                "quotes": quotes_of(c, request_text),
                "modality": c.raw.modality,
                "concept_id": c.raw.concept_id,
            }
            for c in claims
        ],
        "suspected_pairs": [[p.first, p.second] for p in pairs],
    }
    user = f"<<<REQUEST\n{request_text}\nREQUEST>>>\n\n{json.dumps(payload, ensure_ascii=False)}"
    return await llm.complete("conflict", load_prompt("conflict"), user, ConflictOutput)


def _is_change_of_mind(request_text: str, older: LocatedClaim, newer: LocatedClaim) -> bool:
    if newer.spans[0].start < older.spans[-1].end:
        return False
    between = request_text[older.spans[-1].end : newer.spans[0].start]
    if "--- Client reply ---" in between:
        return True
    return any(
        CUES.search(request_text[slice(*sentence_around(request_text, s.start, s.end))])
        for s in newer.spans
    )


def _nature_for(
    pair: Pair, verdict: ConflictVerdict, code_pair: Pair | None
) -> tuple[ConflictNature, ConflictKind]:
    if verdict is ConflictVerdict.TENSION:
        return ConflictNature.POSSIBLE_CONTRADICTION, ConflictKind.TENSION
    if verdict is ConflictVerdict.SCHEDULE_RISK:
        return ConflictNature.SCHEDULE_RISK, ConflictKind.SCHEDULE
    if pair.nature is ConflictNature.SCHEDULE_RISK and verdict is ConflictVerdict.CONFLICT:
        return pair.nature, ConflictKind.SCHEDULE
    if pair.kind is ConflictKind.INCOMPATIBLE or code_pair is None:
        return ConflictNature.POSSIBLE_CONTRADICTION, pair.kind
    return ConflictNature.CONTRADICTION, pair.kind


def resolve(
    request_text: str,
    claims: list[LocatedClaim],
    suspected: list[Pair],
    output: ConflictOutput | None,
) -> Outcome:
    """Without a model answer every suspected pair keeps its code-given nature."""
    by_id = {c.claim_id: c for c in claims}
    code_map = {
        frozenset((p.first, p.second)): p
        for p in suspected
        if p.first in by_id and p.second in by_id
    }
    answers: dict[frozenset[str], tuple[ConflictVerdict, str]] = {}
    for answer in output.pairs if output else []:
        a, b = answer.claim_a, answer.claim_b
        if a == b or a not in by_id or b not in by_id:
            continue
        explanation = answer.explanation.strip() or "These two lines need a clear answer."
        answers[frozenset((a, b))] = (answer.verdict, explanation)

    conflicts: list[Pair] = []
    replaced: dict[str, str] = {}
    all_keys = list(code_map) + [k for k in answers if k not in code_map]
    seen: set[frozenset[str]] = set()
    for key in all_keys:
        if key in seen:
            continue
        seen.add(key)
        code_pair = code_map.get(key)
        if code_pair is not None:
            verdict, explanation = answers.get(
                key, (ConflictVerdict.CONFLICT, code_pair.explanation)
            )
            explanation = (
                explanation
                if code_pair.kind is not ConflictKind.SCHEDULE
                and explanation != "These two lines need a clear answer."
                else code_pair.explanation
            )
            pair = Pair(
                code_pair.first,
                code_pair.second,
                code_pair.kind,
                code_pair.nature,
                FoundBy.BOTH if key in answers else FoundBy.CODE,
                explanation if key in answers else code_pair.explanation,
            )
        else:
            a, b = sorted(key, key=lambda cid: by_id[cid].spans[0].start)
            verdict, explanation = answers[key]
            pair = Pair(
                a,
                b,
                ConflictKind.VALUE,
                ConflictNature.POSSIBLE_CONTRADICTION,
                FoundBy.MODEL,
                explanation,
            )

        if verdict is ConflictVerdict.COMPATIBLE:
            continue
        older, newer = sorted(
            (by_id[pair.first], by_id[pair.second]), key=lambda c: c.spans[0].start
        )
        if verdict is ConflictVerdict.CHANGE_OF_MIND and _is_change_of_mind(
            request_text, older, newer
        ):
            replaced[older.claim_id] = newer.claim_id
            continue
        nature, kind = _nature_for(pair, verdict, code_pair)
        ordered = (older.claim_id, newer.claim_id)
        conflicts.append(
            Pair(ordered[0], ordered[1], kind, nature, pair.found_by, pair.explanation)
        )

    open_conflicts = [p for p in conflicts if p.first not in replaced and p.second not in replaced]
    return Outcome(sorted(open_conflicts, key=lambda p: (p.first, p.second, p.nature)), replaced)
