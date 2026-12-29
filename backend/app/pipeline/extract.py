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


def _concept_list(graph: Graph) -> str:
    concepts = [f"- {c.id}: {c.label}" for c in graph.concepts.values()]
    decisions = [f"- {d.id}: {d.label}" for d in graph.decisions.values()]
    return "\n".join(concepts + decisions)


async def extract(
    llm: StructuredModel, graph: Graph, request_text: str, hits: list[VagueHit]
) -> Completion[ExtractOutput]:
    system = load_prompt("extract").replace("{concepts}", _concept_list(graph))
    listed = "\n".join(f"{h.hit_id}: {h.term}" for h in hits) or "none"
    user = f"<<<REQUEST\n{request_text}\nREQUEST>>>\n\nVague hits:\n{listed}"
    return await llm.complete("extract", system, user, ExtractOutput)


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
