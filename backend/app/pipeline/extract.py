"""Step 2: ask the model for claims, then keep only what code can accept."""

from dataclasses import dataclass

from app.knowledge.graph import Graph
from app.llm.client import Completion, StructuredModel
from app.llm.prompts import load_prompt
from app.llm.schemas import ExtractOutput
from app.pipeline.evidence import locate
from app.pipeline.lexicon import VagueHit
from app.schemas.enums import ProjectType, ProjectTypeSource
from app.schemas.pipeline import LocatedClaim, RawClaim, Span

MAX_CLAIMS = 150


@dataclass(frozen=True)
class Located:
    claims: list[LocatedClaim]
    unlocated: list[RawClaim]


def _concept_list(graph: Graph, request_text: str | None = None) -> str:
    """Return a type-pruned concept catalog when the project type is clear, saving input tokens."""
    if not request_text:
        concepts = [f"- {c.id}: {c.label}" for c in graph.concepts.values()]
        decisions = [f"- {d.id}: {d.label}" for d in graph.decisions.values()]
        return "\n".join(concepts + decisions)

    from app.knowledge.loader import keyword_pattern

    detected_type, _ = keyword_type(graph, request_text)
    if detected_type is ProjectType.PROJECT:
        concepts = [f"- {c.id}: {c.label}" for c in graph.concepts.values()]
        decisions = [f"- {d.id}: {d.label}" for d in graph.decisions.values()]
        return "\n".join(concepts + decisions)

    keep_decisions = set(graph.type_decisions(detected_type))
    keep_decisions.update({"budget", "deadline", "purpose", "audience", "design_style"})
    keep_concepts: set[str] = {"no_backend"}
    for dec_id, dec in graph.decisions.items():
        if dec_id in keep_decisions or any(
            keyword_pattern(k).search(request_text) for k in dec.keywords
        ):
            keep_decisions.add(dec_id)
    for cid, concept in graph.concepts.items():
        if (
            (concept.settles and concept.settles in keep_decisions)
            or any(t in keep_decisions for t in concept.triggers)
            or keyword_pattern(concept.label).search(request_text)
        ):
            keep_concepts.add(cid)
            keep_decisions.update(concept.triggers)

    concepts = [f"- {c.id}: {c.label}" for cid, c in graph.concepts.items() if cid in keep_concepts]
    decisions = [
        f"- {d.id}: {d.label}" for did, d in graph.decisions.items() if did in keep_decisions
    ]
    return "\n".join(concepts + decisions)


async def extract(
    llm: StructuredModel, graph: Graph, request_text: str, hits: list[VagueHit]
) -> Completion[ExtractOutput]:
    system = load_prompt("extract").replace("{concepts}", _concept_list(graph, request_text))
    listed = "\n".join(f"{h.hit_id}: {h.term}" for h in hits) or "none"
    user = f"<<<REQUEST\n{request_text}\nREQUEST>>>\n\nVague hits:\n{listed}"
    return await llm.complete("extract", system, user, ExtractOutput)


async def extract_reply_delta(
    llm: StructuredModel,
    graph: Graph,
    reply_text: str,
    full_text: str,
    prior_summary: str,
    hits: list[VagueHit],
) -> Completion[ExtractOutput]:
    """Extract claims ONLY from the latest client reply + compact prior KG summary."""
    system = load_prompt("extract").replace("{concepts}", _concept_list(graph, full_text))
    listed = "\n".join(f"{h.hit_id}: {h.term}" for h in hits) or "none"
    prior_block = (
        f"\n\nAlready settled earlier (do NOT re-extract):\n{prior_summary}"
        if prior_summary
        else ""
    )
    user = f"<<<REQUEST\n{reply_text}\nREQUEST>>>{prior_block}\n\nVague hits:\n{listed}"
    return await llm.complete("extract", system, user, ExtractOutput)


def locate_reply_claims(
    graph: Graph,
    full_text: str,
    reply_text: str,
    reply_offset: int,
    raw_claims: list[RawClaim],
    prior_claims: list[LocatedClaim],
) -> Located:
    """Locate delta claims inside the new reply (shifting offsets) and deduplicate vs prior."""
    prior_keys = {
        (tuple((s.start, s.end) for s in c.spans), " ".join(c.raw.statement.casefold().split()))
        for c in prior_claims
    }
    prior_spans = {tuple((s.start, s.end) for s in c.spans) for c in prior_claims}
    claims: list[LocatedClaim] = []
    unlocated: list[RawClaim] = []
    next_idx = len(prior_claims) + 1

    for raw in raw_claims[:MAX_CLAIMS]:
        if not raw.statement.strip():
            continue
        raw = raw.model_copy(update={"concept_id": graph.known_id(raw.concept_id)})
        # Prefer locating inside the new reply text first so offsets point to the latest message.
        reply_found = [locate(q, reply_text) for q in raw.quotes]
        if all(s is not None for s in reply_found) and reply_found:
            found = [
                Span(
                    start=s.start + reply_offset,
                    end=s.end + reply_offset,
                    match_kind=s.match_kind,
                    role=s.role,
                )
                for s in reply_found
                if s is not None
            ]
        else:
            full_found = [locate(q, full_text) for q in raw.quotes]
            found = [s for s in full_found if s is not None]
            if not found or len(found) < len(raw.quotes):
                unlocated.append(raw)
                continue

        unique = {(s.start, s.end): s for s in found}
        ordered = [unique[key] for key in sorted(unique)]
        span_sig = tuple((s.start, s.end) for s in ordered)
        norm_stmt = " ".join(raw.statement.casefold().split())
        if (span_sig, norm_stmt) in prior_keys or span_sig in prior_spans:
            continue
        claims.append(LocatedClaim(claim_id=f"c{next_idx}", raw=raw, spans=ordered))
        next_idx += 1
    return Located(claims, unlocated)


def locate_claims(graph: Graph, request_text: str, raw_claims: list[RawClaim]) -> Located:
    claims: list[LocatedClaim] = []
    unlocated: list[RawClaim] = []
    for index, raw in enumerate(raw_claims[:MAX_CLAIMS], start=1):
        if not raw.statement.strip():
            continue
        raw = raw.model_copy(update={"concept_id": graph.known_id(raw.concept_id)})
        spans = [locate(quote, request_text) for quote in raw.quotes]
        found: list[Span] = [s for s in spans if s is not None]
        # One invented quote is enough to distrust the whole claim.
        if not found or len(found) < len(spans):
            unlocated.append(raw)
            continue
        unique = {(s.start, s.end): s for s in found}
        ordered = [unique[key] for key in sorted(unique)]
        claims.append(LocatedClaim(claim_id=f"c{index}", raw=raw, spans=ordered))
    return Located(claims, unlocated)


def keyword_type(graph: Graph, request_text: str) -> tuple[ProjectType, ProjectTypeSource]:
    from app.knowledge.loader import keyword_pattern

    for project_type in graph.type_keyword_order:
        if any(keyword_pattern(k).search(request_text) for k in graph.types[project_type].keywords):
            return project_type, ProjectTypeSource.KEYWORD
    return ProjectType.PROJECT, ProjectTypeSource.KEYWORD


def project_type_of(
    graph: Graph, request_text: str, output: ExtractOutput
) -> tuple[ProjectType, ProjectTypeSource]:
    """The model's type counts only when the words behind it are really in the request."""
    quoted = any(locate(q, request_text) for q in output.project_type_quotes)
    if output.project_type != "unknown" and quoted:
        return ProjectType(output.project_type), ProjectTypeSource.DETECTED
    if output.project_type == "unknown":
        return ProjectType.PROJECT, ProjectTypeSource.DETECTED
    return keyword_type(graph, request_text)
