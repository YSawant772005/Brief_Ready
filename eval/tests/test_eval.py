from __future__ import annotations

import sys
from pathlib import Path
from types import SimpleNamespace

ROOT = Path(__file__).resolve().parents[2]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from eval.cases import CaseError, load_cases, validate_case  # noqa: E402
from eval.run_eval import BaselineOutput, _baseline_to_prediction  # noqa: E402
from eval.scoring import aggregate, score_case, top_five  # noqa: E402

DEV = ROOT / "eval" / "cases" / "dev"
CONFLICTS = ROOT / "eval" / "cases" / "conflicts"


def _case(**overrides):
    data = {
        "id": "mini",
        "title": "Mini",
        "text": "Build a modern website quickly. Budget is Rs 50000. Maybe a blog later.",
        "claims": [
            {
                "id": "c1",
                "category": "deliverable",
                "status": "confirmed",
                "statement": "A website is wanted.",
                "quotes": ["website"],
            },
            {
                "id": "c2",
                "category": "design",
                "status": "unclear",
                "statement": "It should look modern.",
                "quotes": ["modern"],
            },
        ],
        "vague_terms": ["modern", "quickly"],
        "missing": ["purpose", "deadline"],
        "must_ask": ["deadline"],
        "conflicts": [],
        "reviewed_by": None,
    }
    data.update(overrides)
    return data


def _item(key, status, category, start, end, **extra):
    item = {
        "key": key,
        "status": status,
        "category": category,
        "statement": key,
        "provenance": "client_request",
        "concept_id": None,
        "reason_code": None,
        "spans": [{"start": start, "end": end}],
    }
    item.update(extra)
    return item


def _prediction(items=None, **extra):
    pred = {
        "state": "done",
        "limited_reason": None,
        "items": items or [],
        "conflicts": [],
        "questions": [],
        "meta": {"metrics": {"duration_ms": 10.0, "model_calls": 1}},
    }
    pred.update(extra)
    return pred


def test_dev_cases_are_valid_and_flagged_for_review():
    cases = load_cases(DEV)
    assert len(cases) == 10
    assert all(case["needs_review"] is True for case in cases)


def test_conflict_cases_are_valid_and_balanced():
    cases = load_cases(CONFLICTS)
    assert len(cases) == 24
    assert sum(1 for case in cases if case.get("near_miss")) == 12
    assert sum(1 for case in cases if case.get("conflicts")) == 12
    assert all(case["needs_review"] is True for case in cases)


def test_invalid_cases_are_rejected():
    assert validate_case(_case(), "mini") == []
    assert any(
        "not found exactly" in p
        for p in validate_case(
            _case(
                claims=[
                    {
                        "id": "c1",
                        "category": "deliverable",
                        "status": "confirmed",
                        "statement": "x",
                        "quotes": ["not in text"],
                    }
                ]
            ),
            "mini",
        )
    )
    assert any(
        "unknown status" in p
        for p in validate_case(
            _case(
                claims=[
                    {
                        "id": "c1",
                        "category": "deliverable",
                        "status": "maybe",
                        "statement": "x",
                        "quotes": ["website"],
                    }
                ]
            ),
            "mini",
        )
    )
    assert any("does not match file name" in p for p in validate_case(_case(), "other"))
    try:
        load_cases(ROOT / "eval" / "cases" / "missing-dir")
    except CaseError:
        pass
    else:
        raise AssertionError("empty/missing directory should fail")


def test_claim_matching_status_and_evidence():
    case = _case()
    text = case["text"]
    modern = text.index("modern")
    budget = text.index("Budget is Rs 50000")
    pred = _prediction(
        items=[
            _item("c1", "confirmed", "deliverable", 0, len("Build a modern website")),
            _item("c2", "unclear", "design", modern, modern + len("modern")),
            _item(
                "vague:1",
                "unclear",
                "design",
                modern,
                modern + len("modern"),
                statement='"modern"',
            ),
            _item("c3", "confirmed", "budget", budget, budget + len("Budget is Rs 50000")),
            {
                "key": "missing:purpose",
                "status": "missing",
                "category": "goal",
                "statement": "Purpose",
                "provenance": "decision_graph",
                "concept_id": "purpose",
                "spans": [],
            },
        ]
    )
    score = score_case(case, pred)
    assert score["claims"]["labels"] == 2
    assert score["claims"]["predicted"] == 3  # vague item and missing suggestion excluded
    assert score["claims"]["matched"] == 2
    assert score["claims"]["correct_status"] == 2
    assert score["claims"]["false_confirmed"] == 1  # budget is not a labelled claim
    assert score["evidence"]["items_checked"] == 4
    assert score["evidence"]["items_valid"] == 4
    assert score["evidence"]["missing_items_with_quotes"] == 0
    assert score["missing"]["matched"] == 1
    assert score["missing"]["predicted"] == 1
    assert score["vague"]["predicted"] == 1
    assert score["vague"]["matched"] == 1  # "modern" is labelled, "quickly" was not flagged


def test_baseline_invented_quote_is_invalid_and_false_confirmed():
    text = "Build a website for a bakery."
    case = _case(
        text=text,
        claims=[
            {
                "id": "c1",
                "category": "deliverable",
                "status": "confirmed",
                "statement": "A website is wanted.",
                "quotes": ["website"],
            }
        ],
        vague_terms=[],
        missing=[],
        must_ask=[],
    )
    output = BaselineOutput.model_validate(
        {
            "claims": [
                {
                    "category": "deliverable",
                    "statement": "A website is wanted.",
                    "status": "confirmed",
                    "quote": "website",
                },
                {
                    "category": "feature",
                    "statement": "Online ordering is wanted.",
                    "status": "confirmed",
                    "quote": "online ordering",
                },
                {
                    "category": "timeline",
                    "statement": "Launch is soon.",
                    "status": "unclear",
                    "quote": "soon",
                },
            ]
        }
    )
    completion = SimpleNamespace(
        model="m", host="groq", prompt_tokens=1, completion_tokens=1, duration_ms=2.0
    )
    pred = _baseline_to_prediction(text, output, completion)
    score = score_case(case, pred)
    assert score["claims"]["labels"] == 1
    assert score["claims"]["predicted"] == 3
    assert score["claims"]["matched"] == 1
    assert score["claims"]["false_confirmed"] == 1
    assert score["evidence"]["items_checked"] == 3
    assert score["evidence"]["items_valid"] == 1
    assert score["evidence"]["invalid_quotes"] == 2


def test_questions_top_five_and_missing_concept():
    items = [
        {
            "key": "missing:deadline",
            "status": "missing",
            "category": "timeline",
            "concept_id": "deadline",
            "provenance": "decision_graph",
            "spans": [],
        },
        {
            "key": "c1",
            "status": "unclear",
            "category": "design",
            "concept_id": None,
            "provenance": "client_request",
            "spans": [],
        },
    ]
    questions = [
        {"item_key": "missing:deadline", "bucket": "ask_first", "rank": i + 1} for i in range(6)
    ]
    questions.append({"item_key": "c1", "bucket": "ask_later", "rank": 7})
    five = top_five(_prediction(items=items, questions=questions))
    assert len(five) == 5
    assert five[0]["concept_id"] == "deadline"


def test_conflicts_and_near_miss():
    text = "Launch must be 1 March. We have until the end of April."
    a_start, b_start = text.index("1 March"), text.index("end of April")
    case = _case(
        text=text,
        claims=[
            {
                "id": "c1",
                "category": "timeline",
                "status": "unclear",
                "statement": "Launch dates differ.",
                "quotes": ["1 March"],
            }
        ],
        vague_terms=[],
        missing=[],
        must_ask=[],
        conflicts=[{"nature": "contradiction", "quotes": ["1 March", "end of April"]}],
    )
    conflict = {
        "nature": "contradiction",
        "side_a": {
            "statement": "1 March",
            "spans": [{"start": a_start, "end": a_start + len("1 March")}],
        },
        "side_b": {
            "statement": "end of April",
            "spans": [{"start": b_start, "end": b_start + len("end of April")}],
        },
    }
    pred = _prediction(items=[], conflicts=[conflict])
    score = score_case(case, pred, check_conflicts=True)
    assert score["conflicts"]["expected"] == 1
    assert score["conflicts"]["found"] == 1
    assert score["conflicts"]["false_alarms"] == 0

    near = _case(conflicts=[], near_miss=True, text=text)
    wrong_nature = _prediction(items=[], conflicts=[{**conflict, "nature": "schedule_risk"}])
    score_near = score_case(near, wrong_nature, check_conflicts=True)
    assert score_near["conflicts"]["expected"] == 0
    assert score_near["conflicts"]["false_alarms"] == 1
    summary = aggregate([score, score_near], check_conflicts=True)
    assert summary["conflicts"]["recall"] == 1.0
    assert summary["conflicts"]["near_misses"] == 1
    assert summary["conflicts"]["near_misses_flagged"] == 1
    assert summary["conflicts"]["false_alarm_rate"] == 1.0


def test_aggregate_reports_counts_and_rates():
    case = _case()
    pred = _prediction(
        items=[_item("c1", "confirmed", "deliverable", 0, 25)],
        meta={"metrics": {"duration_ms": 100.0}},
    )
    summary = aggregate([score_case(case, pred), score_case(case, pred)])
    assert summary["cases"] == 2
    assert summary["claims"]["labels"] == 4
    assert summary["claims"]["matched"] == 2
    assert summary["claims"]["precision"] == 1.0
    assert summary["claims"]["recall"] == 0.5
    assert summary["false_confirmed"]["rate"] == 0.0
    assert summary["evidence"]["span_validity"] == 1.0
    assert summary["time_ms"]["p95"] == 100.0
