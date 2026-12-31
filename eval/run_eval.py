"""Run the labelled evaluation sets against BriefReady and the single-prompt baseline.

Examples (from the repository root, with backend/.venv available):
    backend/.venv/Scripts/python eval/run_eval.py --set dev --logic both
    backend/.venv/Scripts/python eval/run_eval.py --set conflicts --logic briefready
    backend/.venv/Scripts/python eval/run_eval.py --set heldout --logic both

Results are written to eval/results/ and should be committed. Model outputs are cached
in eval/.cache/ (gitignored) until the git commit, case text, prompt versions, graph
version or model settings change. Commit code before a formal run, or pass --no-cache.
"""

from __future__ import annotations

import argparse
import asyncio
import hashlib
import json
import platform
import subprocess
import sys
import time
from datetime import UTC, datetime
from pathlib import Path
from typing import Any, Literal

from pydantic import BaseModel

EVAL_DIR = Path(__file__).resolve().parent
REPO = EVAL_DIR.parent
BACKEND = REPO / "backend"
for _path in (str(REPO), str(BACKEND)):
    if _path not in sys.path:
        sys.path.insert(0, _path)

from eval.cases import CaseError, load_cases  # noqa: E402
from eval.scoring import aggregate, occurrences, score_case  # noqa: E402

SCORING_VERSION = "1"
BASELINE_VERSION = "baseline_v1"
CACHE_DIR = EVAL_DIR / ".cache"
RESULTS_DIR = EVAL_DIR / "results"
SET_DIRS = {
    "dev": EVAL_DIR / "cases" / "dev",
    "heldout": EVAL_DIR / "cases" / "heldout",
    "conflicts": EVAL_DIR / "cases" / "conflicts",
}
CHECK_CONFLICTS_SETS = {"conflicts"}


class BaselineOutput(BaseModel):
    """Plain single-prompt answer. Status is whatever the model says, unlike BriefReady."""

    class Claim(BaseModel):
        category: Literal[
            "goal",
            "deliverable",
            "feature",
            "quality",
            "design",
            "content",
            "timeline",
            "budget",
            "constraint",
            "responsibility",
            "audience",
            "acceptance",
        ]
        statement: str
        status: Literal["confirmed", "unclear", "missing"]
        quote: str

    claims: list[Claim]


def _git(*args: str) -> str:
    try:
        return subprocess.check_output(
            ["git", *args], cwd=REPO, text=True, stderr=subprocess.DEVNULL
        ).strip()
    except (OSError, subprocess.CalledProcessError):
        return ""


def _commit_info() -> tuple[str, bool]:
    commit = _git("rev-parse", "HEAD") or "unknown"
    dirty = bool(_git("status", "--porcelain"))
    return commit, dirty


def _baseline_prompt() -> str:
    return (EVAL_DIR / "baseline_prompt.md").read_text(encoding="utf-8")


def _model_config() -> dict[str, Any]:
    from app.config import get_settings
    from app.knowledge.loader import load_graph
    from app.llm.prompts import VERSIONS

    settings = get_settings()
    return {
        "extract_model": settings.extract_model,
        "extract_fallback_model": settings.extract_fallback_model,
        "support_model": settings.support_model,
        "support_fallback_model": settings.support_fallback_model,
        "conflict_model": settings.conflict_model,
        "conflict_fallback_model": settings.conflict_fallback_model,
        "prompt_versions": dict(VERSIONS),
        "graph_version": load_graph().version,
        "baseline_version": BASELINE_VERSION,
        "baseline_prompt_sha256": hashlib.sha256(_baseline_prompt().encode()).hexdigest()[:16],
    }


def _cache_path(mode: str, case: dict[str, Any], config: dict[str, Any], commit: str) -> Path:
    payload = {
        "mode": mode,
        "scoring_version": SCORING_VERSION,
        "commit": commit,
        "case_id": case["id"],
        "text": case["text"],
        "model_config": config,
    }
    digest = hashlib.sha256(json.dumps(payload, sort_keys=True).encode()).hexdigest()[:24]
    return CACHE_DIR / f"{mode}-{case['id']}-{digest}.json"


async def _briefready_prediction(case: dict[str, Any]) -> dict[str, Any]:
    from app.pipeline import runner

    async def on_stage(_state: Any) -> None:
        return None

    result = await runner.analyse(case["text"], None, on_stage)
    return result.model_dump(mode="json")


def _baseline_to_prediction(text: str, output: BaselineOutput, completion: Any) -> dict[str, Any]:
    items: list[dict[str, Any]] = []
    for index, claim in enumerate(output.claims, start=1):
        spans = occurrences(text, claim.quote) if claim.status != "missing" else []
        items.append(
            {
                "key": f"b{index}",
                "status": claim.status,
                "category": claim.category,
                "statement": claim.statement,
                "provenance": "client_request",
                "concept_id": None,
                "reason_code": None,
                "spans": [{"start": start, "end": end, "role": "support"} for start, end in spans],
                "invalid_quotes": 1 if claim.status != "missing" and not spans else 0,
            }
        )
    return {
        "state": "done",
        "limited_reason": None,
        "items": items,
        "conflicts": [],
        "questions": [],
        "blocked": [],
        "meta": {
            "model": completion.model,
            "host": completion.host,
            "prompt_versions": {"baseline": BASELINE_VERSION},
            "graph_version": "",
            "metrics": {
                "prompt_tokens": completion.prompt_tokens,
                "completion_tokens": completion.completion_tokens,
                "model_calls": 1,
                "duration_ms": completion.duration_ms,
            },
        },
    }


async def _baseline_prediction(case: dict[str, Any]) -> dict[str, Any]:
    from app.llm.client import build_llm

    llm = build_llm()
    user = f"<<<REQUEST\n{case['text']}\nREQUEST>>>"
    completion = await llm.complete("extract", _baseline_prompt(), user, BaselineOutput)
    return _baseline_to_prediction(case["text"], completion.data, completion)


async def _predict(
    mode: str, case: dict[str, Any], config: dict[str, Any], commit: str, use_cache: bool
) -> tuple[dict[str, Any], bool]:
    path = _cache_path(mode, case, config, commit)
    if use_cache and path.is_file():
        cached = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(cached, dict) and "prediction" in cached:
            return cached["prediction"], True
    prediction = (
        await _briefready_prediction(case)
        if mode == "briefready"
        else await _baseline_prediction(case)
    )
    # Limited or failed BriefReady runs are never cached, so a later run can try again.
    if not (mode == "briefready" and prediction.get("state") != "done"):
        CACHE_DIR.mkdir(parents=True, exist_ok=True)
        path.write_text(
            json.dumps(
                {
                    "case_id": case["id"],
                    "mode": mode,
                    "commit": commit,
                    "prediction": prediction,
                },
                ensure_ascii=False,
                indent=2,
            ),
            encoding="utf-8",
        )
    return prediction, False


def _ratio(part: int, whole: int) -> str:
    if not whole:
        return "n/a (0 of 0)"
    return f"{part} of {whole} ({part / whole * 100:.1f}%)"


def print_summary(summary: dict[str, Any], mode: str) -> None:
    print(f"\n== {mode} ==")
    print(f"Cases: {summary['cases']}  States: {summary['states']}")
    claims = summary["claims"]
    print(f"Claim recall: {_ratio(claims['matched'], claims['labels'])}")
    print(f"Claim precision: {_ratio(claims['matched'], claims['predicted'])}")
    print(f"Status accuracy (matched): {_ratio(claims['correct_status'], claims['matched'])}")
    fc = summary["false_confirmed"]
    print(f"False-Confirmed Rate: {_ratio(fc['false'], fc['confirmed'])}")
    ev = summary["evidence"]
    print(f"Evidence validity (items): {_ratio(ev['items_valid'], ev['items_checked'])}")
    print(f"Evidence validity (quotes): {_ratio(ev['spans_valid'], ev['spans_total'])}")
    if ev["invalid_quotes"]:
        print(f"Invalid model quotes: {ev['invalid_quotes']}")
    if ev["missing_items_with_quotes"]:
        print(f"Missing items carrying quotes: {ev['missing_items_with_quotes']}")
    if mode == "briefready":
        vague = summary["vague_terms"]
        print(f"Vague-term recall: {_ratio(vague['matched'], vague['labels'])}")
        print(f"Vague-term precision: {_ratio(vague['matched'], vague['predicted'])}")
        missing = summary["missing_decisions"]
        print(f"Missing-decision recall: {_ratio(missing['matched'], missing['labels'])}")
        print(f"Missing-decision precision: {_ratio(missing['matched'], missing['predicted'])}")
        q = summary["must_ask_top5"]
        print(f"Must-ask decisions in top five: {_ratio(q['top5_matched'], q['labels'])}")
        if "conflicts" in summary:
            c = summary["conflicts"]
            print(f"Conflict recall: {_ratio(c['found'], c['expected'])}")
            print(
                "Near-miss false-alarm rate: "
                f"{_ratio(c['near_misses_flagged'], c['near_misses'])}"
                f" (all conflict false alarms: {c['false_alarms']})"
            )
    print(f"Time ms: p50={summary['time_ms']['p50']} p95={summary['time_ms']['p95']}")


async def run_set(
    set_name: str,
    logic: str,
    cases_dir: Path,
    *,
    use_cache: bool,
    allow_limited: bool,
    label: str,
    delay: float = 0.0,
) -> Path:
    from app.config import get_settings

    cases = load_cases(cases_dir)
    settings = get_settings()
    key = settings.groq_api_key
    if not (key and key.get_secret_value().strip()):
        raise SystemExit(
            "GROQ_API_KEY is not set. Add it to .env (see README) before running the evaluation."
        )
    commit, dirty = _commit_info()
    config = _model_config()
    check_conflicts = set_name in CHECK_CONFLICTS_SETS or any(c.get("conflicts") for c in cases)
    modes = ["briefready", "baseline"] if logic == "both" else [logic]
    result: dict[str, Any] = {
        "metadata": {
            "run_at": datetime.now(UTC).isoformat(timespec="seconds"),
            "set": set_name,
            "logic": logic,
            "cases_dir": str(cases_dir.relative_to(REPO)),
            "case_count": len(cases),
            "cases_reviewed": sum(1 for c in cases if c.get("needs_review") is False),
            "cases_needs_human_review": sum(1 for c in cases if c.get("needs_review")),
            "commit": commit,
            "working_tree_dirty": dirty,
            "scoring_version": SCORING_VERSION,
            "python": platform.python_version(),
            "platform": platform.platform(),
            **config,
            "modes": {},
        },
        "cases": [],
    }
    for mode in modes:
        started = time.perf_counter()
        scores: list[dict[str, Any]] = []
        cache_hits = 0
        for case in cases:
            prediction, cached = await _predict(mode, case, config, commit, use_cache)
            cache_hits += int(cached)
            state = prediction.get("state")
            if mode == "briefready" and state != "done" and not allow_limited:
                reason = prediction.get("limited_reason") or state
                raise SystemExit(
                    f"Case {case['id']} ended in state {state!r} ({reason}). "
                    "Not writing misleading scores. Check quota/key, or pass --allow-limited "
                    "to record a limited-mode run."
                )
            score = score_case(case, prediction, check_conflicts=check_conflicts)
            score["id"] = case["id"]
            score["title"] = case["title"]
            score["needs_human_review"] = bool(case.get("needs_review"))
            score["briefready_notices"] = prediction.get("notices", [])
            score["briefready_blocked"] = len(prediction.get("blocked") or [])
            scores.append(score)
            print(
                f"{mode:10} {case['id']:12} state={state:<12} "
                f"claims matched={score['claims']['matched']}/"
                f"{score['claims']['labels']} "
                f"false_confirmed={score['claims']['false_confirmed']} "
                f"time={score['duration_ms']}ms"
            )
            if delay > 0 and not cached:
                await asyncio.sleep(delay)
        summary = aggregate(scores, check_conflicts=check_conflicts)
        summary["cache_hits"] = cache_hits
        summary["wall_seconds"] = round(time.perf_counter() - started, 1)
        result["metadata"]["modes"][mode] = summary
        result["cases"].append({"mode": mode, "scores": scores})
        print_summary(summary, mode)

    RESULTS_DIR.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now(UTC).strftime("%Y%m%dT%H%M%SZ")
    out = RESULTS_DIR / f"{stamp}-{label}-{logic}.json"
    out.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"\nWrote {out}")
    if dirty:
        print("WARNING: working tree was dirty. Commit before treating these numbers as final.")
    return out


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--set", dest="set_name", choices=sorted(SET_DIRS), default="dev")
    parser.add_argument("--logic", choices=["briefready", "baseline", "both"], default="both")
    parser.add_argument("--no-cache", action="store_true", help="ignore cached model outputs")
    parser.add_argument(
        "--allow-limited",
        action="store_true",
        help="record limited-mode BriefReady runs instead of stopping (for D2 evidence)",
    )
    parser.add_argument("--label", default=None, help="short label used in the result file name")
    parser.add_argument("--cases-dir", type=Path, default=None)
    parser.add_argument(
        "--delay",
        type=float,
        default=0.0,
        help="seconds to pause after each uncached model run (helps free-tier rate limits)",
    )
    args = parser.parse_args(argv)
    cases_dir = (args.cases_dir or SET_DIRS[args.set_name]).resolve()
    if not cases_dir.is_dir():
        print(f"No cases directory: {cases_dir}", file=sys.stderr)
        return 2
    label = args.label or args.set_name
    try:
        asyncio.run(
            run_set(
                args.set_name,
                args.logic,
                cases_dir,
                use_cache=not args.no_cache,
                allow_limited=args.allow_limited,
                label=label,
                delay=args.delay,
            )
        )
    except CaseError as error:
        print(f"Invalid case: {error}", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
