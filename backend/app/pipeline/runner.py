"""Runs the steps in order. Nothing here touches the database."""

import asyncio
import time
import weakref
from collections.abc import Awaitable, Callable
from datetime import date
from typing import Any

import structlog

from app.config import get_settings
from app.knowledge.graph import Graph
from app.knowledge.loader import load_graph
from app.llm.client import (
    Completion,
    LLMError,
    ModelUnavailable,
    NoModelConfigured,
    StructuredModel,
    build_llm,
)
from app.llm.prompts import VERSIONS
from app.pipeline.conflicts import code_pairs, resolve, review_conflicts
from app.pipeline.discover import discover, with_paths
from app.pipeline.extract import extract, keyword_type, locate_claims, project_type_of
from app.pipeline.lexicon import RELATIVE_DATE_CLASS, VagueHit, find_vague
from app.pipeline.rank import rank_questions
from app.pipeline.status import blocked_claim, build_items, cover_vague, merge_duplicates
from app.pipeline.support import check_support, combine
from app.schemas.enums import BlockedReason, Modality, ProjectType, RunState
from app.schemas.pipeline import AnalysisResult, ItemDraft, RediscoverResult, RunMeta

OnStage = Callable[[RunState], Awaitable[None]]

log = structlog.get_logger()

SUPPORT_UNAVAILABLE = "support_check_unavailable"
CONFLICT_UNAVAILABLE = "conflict_check_unavailable"
NOTHING_FOUND = "no_requirements_found"
_LIMITED_REASONS = {
    "no_model": "No language model is set up, so the request was not analysed.",
    "unavailable": "The language model could not be reached, so the request was not analysed.",
    "timeout": "The analysis took too long, so only basic checks were run.",
    "rate_limited": (
        "The free daily allowance for the language model has been used up, "
        "so only basic checks were run."
    ),
}

_QUEUES: weakref.WeakKeyDictionary[asyncio.AbstractEventLoop, asyncio.Semaphore] = (
    weakref.WeakKeyDictionary()
)


def _queue() -> asyncio.Semaphore:
    loop = asyncio.get_running_loop()
    sem = _QUEUES.get(loop)
    if sem is None:
        sem = _QUEUES[loop] = asyncio.Semaphore(1)
    return sem


def _meta(graph: Graph, completions: list[Completion[Any]], started: float) -> RunMeta:
    models = list(dict.fromkeys(c.model for c in completions))
    return RunMeta(
        model=", ".join(models) if models else None,
        host=completions[0].host if completions else None,
        prompt_versions=dict(VERSIONS) if completions else {},
        graph_version=graph.version,
        metrics={
            "prompt_tokens": sum(c.prompt_tokens for c in completions),
            "completion_tokens": sum(c.completion_tokens for c in completions),
            "model_calls": len(completions),
            "duration_ms": round((time.perf_counter() - started) * 1000, 1),
        },
    )


async def _optional(call: Awaitable[Any]) -> Any:
    try:
        return await call
    except LLMError:
        return None


async def _skipped() -> None:
    return None


async def _full(
    llm: StructuredModel,
    graph: Graph,
    request_text: str,
    received_on: date | None,
    on_stage: OnStage,
    started: float,
) -> AnalysisResult:
    await on_stage(RunState.EXTRACTING)
    hits = find_vague(request_text, received_on)
    extraction = await extract(llm, graph, request_text, hits)
    output = extraction.data
    located = locate_claims(graph, request_text, output.claims)

    await on_stage(RunState.VERIFYING)
    checked = [c for c in located.claims if c.raw.modality is not Modality.BACKGROUND]
    suspected = code_pairs(graph, checked, request_text)
    support_call, conflict_call = await asyncio.gather(
        _optional(check_support(llm, request_text, checked)) if checked else _skipped(),
        _optional(review_conflicts(llm, request_text, checked, suspected))
        if len(checked) >= 2
        else _skipped(),
    )
    notices = []
    if checked and support_call is None:
        notices.append(SUPPORT_UNAVAILABLE)
    if len(checked) >= 2 and conflict_call is None:
        notices.append(CONFLICT_UNAVAILABLE)

    await on_stage(RunState.DISCOVERING)
    verdicts = combine(request_text, checked, support_call.data if support_call else None)
    supported = [c for c in checked if verdicts[c.claim_id].support != "unsupported"]
    outcome = resolve(
        request_text, supported, suspected, conflict_call.data if conflict_call else None
    )

    dismissed_hits = {a.hit_id for a in output.vague_hits if not a.describes_project}
    flagged = [h for h in hits if h.cls is RELATIVE_DATE_CLASS or h.hit_id not in dismissed_hits]
    built = build_items(graph, request_text, checked, verdicts, outcome, flagged, received_on)
    blocked = [
        blocked_claim(raw, BlockedReason.QUOTE_NOT_FOUND) for raw in located.unlocated
    ] + built.blocked
    project_type, source = project_type_of(graph, request_text, output)
    completions = [c for c in (extraction, support_call, conflict_call) if c]

    nothing_asked = (
        project_type is ProjectType.PROJECT
        and not built.items
        and not any(c.modality is not Modality.BACKGROUND for c in output.claims)
    )
    if nothing_asked:
        return AnalysisResult(
            state=RunState.DONE,
            notices=[*notices, NOTHING_FOUND],
            project_type=project_type,
            project_type_source=source,
            items=[],
            meta=_meta(graph, completions, started),
        )

    found = discover(graph, request_text, project_type, built.items)
    items = with_paths(graph, built.items, found) + found.mentioned + found.missing
    return AnalysisResult(
        state=RunState.DONE,
        notices=notices,
        project_type=project_type,
        project_type_source=source,
        items=items,
        conflicts=built.conflicts,
        questions=rank_questions(graph, request_text, items, found),
        blocked=blocked,
        meta=_meta(graph, completions, started),
    )


async def _limited(
    graph: Graph,
    request_text: str,
    received_on: date | None,
    on_stage: OnStage,
    reason: str,
    started: float,
) -> AnalysisResult:
    await on_stage(RunState.DISCOVERING)
    hits: list[VagueHit] = find_vague(request_text, received_on)
    flagged = merge_duplicates(graph, cover_vague(graph, request_text, [], hits))
    project_type, source = keyword_type(graph, request_text)
    # No absence check: decisions are "not analysed", which the interface shows for Missing.
    found = discover(graph, request_text, project_type, flagged, check_mentions=False)
    items = with_paths(graph, flagged, found) + found.missing
    return AnalysisResult(
        state=RunState.DONE_LIMITED,
        limited_reason=_LIMITED_REASONS[reason],
        project_type=project_type,
        project_type_source=source,
        items=items,
        questions=rank_questions(graph, request_text, items, found),
        meta=_meta(graph, [], started),
    )


async def analyse(request_text: str, received_on: date | None, on_stage: OnStage) -> AnalysisResult:
    graph = load_graph()
    started = time.perf_counter()
    settings = get_settings()
    try:
        llm = build_llm()
    except NoModelConfigured:
        return await _limited(graph, request_text, received_on, on_stage, "no_model", started)

    queue = _queue()
    while True:
        try:
            await asyncio.wait_for(queue.acquire(), timeout=15.0)
            break
        except TimeoutError:
            await on_stage(RunState.QUEUED)

    try:
        started = time.perf_counter()
        async with asyncio.timeout(settings.run_timeout_seconds):
            return await _full(llm, graph, request_text, received_on, on_stage, started)
    except ModelUnavailable as error:
        reason = "rate_limited" if error.reason == "rate_limited" else "unavailable"
    except LLMError:
        reason = "unavailable"
    except TimeoutError:
        reason = "timeout"
    finally:
        queue.release()
    log.warning("limited_mode", reason=reason)
    return await _limited(graph, request_text, received_on, on_stage, reason, started)


def rediscover(
    request_text: str,
    project_type: ProjectType,
    kept_items: list[ItemDraft],
    dismissed_keys: frozenset[str] = frozenset(),
) -> RediscoverResult:
    """Rebuild Missing items and every question without a model call.

    A decision that becomes active only now and is mentioned in the text comes back in
    `missing` with status UNCLEAR, because it was mentioned.
    """
    graph = load_graph()
    found = discover(graph, request_text, project_type, kept_items, dismissed_keys)
    new = found.mentioned + found.missing
    items = with_paths(graph, kept_items, found) + new
    return RediscoverResult(
        missing=new,
        questions=rank_questions(graph, request_text, items, found, dismissed_keys),
    )
