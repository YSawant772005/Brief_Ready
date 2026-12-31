"""Zero-AI same & similar request question reuse cache (per workspace).

When a new client submits the exact same or a very similar initial request as a past
project in the same workspace, BriefReady immediately returns the proven set of
follow-up questions at $0 (0 LLM calls). Live Groq AI runs once the client replies!
"""

from __future__ import annotations

import hashlib
import json
import math
import re
from collections import Counter
from datetime import date

from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import Settings
from app.knowledge.loader import load_graph
from app.models import WorkspaceRequestCache, new_id, utcnow
from app.pipeline.extract import keyword_type
from app.pipeline.lexicon import find_vague
from app.pipeline.status import cover_vague, merge_duplicates
from app.schemas.enums import ItemStatus, ProjectType, ProjectTypeSource, RunState
from app.schemas.pipeline import AnalysisResult, ItemDraft, QuestionDraft, RunMeta
from app.services import samples

SAME_REQUEST_NOTICE = "same_request_reused"
SIMILAR_REQUEST_NOTICE = "similar_request_reused"
SIMILARITY_THRESHOLD = 0.58

_WORD_RE = re.compile(r"[a-z0-9]+")
_STOPWORDS = frozenset(
    {
        "a",
        "an",
        "and",
        "are",
        "as",
        "at",
        "be",
        "build",
        "can",
        "create",
        "for",
        "from",
        "have",
        "hi",
        "hello",
        "i",
        "in",
        "is",
        "it",
        "make",
        "me",
        "my",
        "need",
        "of",
        "on",
        "or",
        "our",
        "please",
        "that",
        "the",
        "this",
        "to",
        "want",
        "we",
        "with",
        "would",
        "you",
    }
)


def _norm_text(text: str) -> str:
    return " ".join(text.casefold().split())


def _request_hash(text: str, received_on: date | None) -> str:
    raw = f"{_norm_text(text)}|{received_on.isoformat() if received_on else ''}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def _tokens(text: str) -> list[str]:
    words = _WORD_RE.findall(text.casefold())
    filtered = sorted({w for w in words if len(w) >= 2 and w not in _STOPWORDS})
    return filtered or sorted({w for w in words if len(w) >= 2})


def _trigrams(text: str) -> dict[str, float]:
    clean = " ".join(_WORD_RE.findall(text.casefold()))
    if len(clean) < 3:
        return {}
    counts: Counter[str] = Counter()
    padded = f" {clean} "
    for i in range(len(padded) - 2):
        gram = padded[i : i + 3]
        if gram.strip():
            counts[gram] += 1
    top = counts.most_common(140)
    norm = math.sqrt(sum(v * v for _, v in top))
    return {k: round(v / norm, 4) for k, v in top} if norm > 0 else {}


def _cosine(a: dict[str, float], b: dict[str, float]) -> float:
    if not a or not b:
        return 0.0
    if len(a) > len(b):
        a, b = b, a
    return sum(v * b[k] for k, v in a.items() if k in b)


def _similarity(
    tok_a: list[str], vec_a: dict[str, float], tok_b: list[str], vec_b: dict[str, float]
) -> float:
    set_a, set_b = set(tok_a), set(tok_b)
    union = len(set_a | set_b)
    jaccard = (len(set_a & set_b) / union) if union else 0.0
    cos = _cosine(vec_a, vec_b)
    return 0.50 * jaccard + 0.50 * cos


def _build_similar_result(
    request_text: str, received_on: date | None, matched: AnalysisResult
) -> AnalysisResult:
    """Reuse only the proven Missing decisions & Questions — NEVER Client A's confirmed facts."""
    graph = load_graph()
    hits = find_vague(request_text, received_on)
    own_vague = merge_duplicates(graph, cover_vague(graph, request_text, [], hits))

    reused_missing: list[ItemDraft] = [
        item.model_copy(update={"spans": []})
        for item in matched.items
        if item.status is ItemStatus.MISSING
    ]
    missing_keys = {item.key for item in reused_missing}
    reused_questions: list[QuestionDraft] = [
        q for q in matched.questions if q.item_key in missing_keys
    ]
    # Re-index ranks cleanly from 1..N while keeping exact same question wording & buckets.
    ranked_questions = [
        q.model_copy(update={"rank": idx}) for idx, q in enumerate(reused_questions, start=1)
    ]

    return AnalysisResult(
        state=RunState.DONE,
        notices=[SIMILAR_REQUEST_NOTICE],
        project_type=matched.project_type,
        project_type_source=ProjectTypeSource.KEYWORD,
        items=[*own_vague, *reused_missing],
        conflicts=[],
        questions=ranked_questions,
        blocked=[],
        meta=RunMeta(
            model=None,
            host=None,
            prompt_versions={},
            graph_version=graph.version,
            metrics={
                "prompt_tokens": 0.0,
                "completion_tokens": 0.0,
                "model_calls": 0.0,
                "llm_calls_saved": 3.0,
                "request_cache_hit": 1.0,
            },
        ),
    )


async def store_initial_result(
    session: AsyncSession,
    settings: Settings,
    workspace_id: str,
    request_text: str,
    received_on: date | None,
    result: AnalysisResult,
) -> None:
    """Cache clean initial-request results so repeat/similar requests skip AI ($0)."""
    if "--- Client reply ---" in request_text:
        return
    if result.state != RunState.DONE or any("unavailable" in n for n in result.notices):
        return
    if any(n in (SAME_REQUEST_NOTICE, SIMILAR_REQUEST_NOTICE) for n in result.notices):
        return
    if not result.questions:
        return

    rhash = _request_hash(request_text, received_on)
    ekey = samples.cache_key(settings)
    existing = await session.scalar(
        select(WorkspaceRequestCache).where(
            WorkspaceRequestCache.workspace_id == workspace_id,
            WorkspaceRequestCache.request_hash == rhash,
        )
    )
    payload = result.model_dump(mode="json")
    if existing is not None:
        existing.engine_key = ekey
        existing.project_type = result.project_type.value
        existing.request_text = request_text
        existing.tokens = _tokens(request_text)
        existing.trigram_vec = _trigrams(request_text)
        existing.result = payload
        existing.updated_at = utcnow()
        return

    session.add(
        WorkspaceRequestCache(
            id=new_id(),
            workspace_id=workspace_id,
            request_hash=rhash,
            engine_key=ekey,
            project_type=result.project_type.value,
            request_text=request_text,
            tokens=_tokens(request_text),
            trigram_vec=_trigrams(request_text),
            result=payload,
            hit_count=0,
        )
    )


async def match_initial_request(
    session: AsyncSession,
    settings: Settings,
    workspace_id: str,
    request_text: str,
    received_on: date | None,
) -> AnalysisResult | None:
    """Match an exact or similar past initial request in this workspace at $0 (0 AI calls)."""
    if "--- Client reply ---" in request_text:
        return None
    ekey = samples.cache_key(settings)
    rhash = _request_hash(request_text, received_on)

    # 1. Exact request match -> reuse exact verified result & same set of questions ($0)
    exact = await session.scalar(
        select(WorkspaceRequestCache).where(
            WorkspaceRequestCache.workspace_id == workspace_id,
            WorkspaceRequestCache.request_hash == rhash,
            WorkspaceRequestCache.engine_key == ekey,
        )
    )
    if exact is not None:
        try:
            cached = AnalysisResult.model_validate_json(json.dumps(exact.result))
        except ValidationError:
            cached = None
        if cached is not None and exact.request_text == request_text:
            exact.hit_count += 1
            exact.updated_at = utcnow()
            cached.notices = [*cached.notices, SAME_REQUEST_NOTICE]
            cached.meta = cached.meta.model_copy(
                update={
                    "metrics": {
                        "prompt_tokens": 0.0,
                        "completion_tokens": 0.0,
                        "model_calls": 0.0,
                        "llm_calls_saved": 3.0,
                        "request_cache_hit": 1.0,
                    }
                }
            )
            return cached

    # 2. Similar request match -> same proven question set at $0 (no copied confirmed facts!)
    candidates = list(
        await session.scalars(
            select(WorkspaceRequestCache)
            .where(
                WorkspaceRequestCache.workspace_id == workspace_id,
                WorkspaceRequestCache.engine_key == ekey,
            )
            .order_by(WorkspaceRequestCache.updated_at.desc())
            .limit(30)
        )
    )
    if not candidates:
        return None

    graph = load_graph()
    inferred_type, _ = keyword_type(graph, request_text)
    q_tokens = _tokens(request_text)
    q_vec = _trigrams(request_text)

    best_score = 0.0
    best_row: WorkspaceRequestCache | None = None
    for row in candidates:
        # Require compatible project type when keyword_type recognizes one.
        if inferred_type is not ProjectType.PROJECT and row.project_type != inferred_type.value:
            continue
        score = _similarity(q_tokens, q_vec, row.tokens or [], row.trigram_vec or {})
        if score > best_score:
            best_score = score
            best_row = row

    if best_row is None or best_score < SIMILARITY_THRESHOLD:
        return None

    try:
        matched = AnalysisResult.model_validate_json(json.dumps(best_row.result))
    except ValidationError:
        return None
    best_row.hit_count += 1
    best_row.updated_at = utcnow()
    return _build_similar_result(request_text, received_on, matched)
