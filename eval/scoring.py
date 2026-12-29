"""Pure scoring for BriefReady and the single-prompt baseline.

Inputs are plain dictionaries:
- a case loaded by `cases.load_case`;
- a prediction shaped like `AnalysisResult.model_dump(mode="json")` for BriefReady,
  or the converted baseline output (also shaped to match).

Every rate reports its counts so a small set cannot mislead. `None` means the
denominator was zero.
"""

from __future__ import annotations

from typing import Any

Span = tuple[int, int]


def occurrences(text: str, quote: str) -> list[Span]:
    if not quote:
        return []
    found: list[Span] = []
    start = 0
    while True:
        index = text.find(quote, start)
        if index < 0:
            return found
        found.append((index, index + len(quote)))
        start = index + 1


def overlap(a: Span, b: Span) -> int:
    return max(0, min(a[1], b[1]) - max(a[0], b[0]))


def _spans(value: Any) -> list[Span]:
    result: list[Span] = []
    if not isinstance(value, list):
        return result
    for span in value:
        if isinstance(span, dict):
            start, end = span.get("start"), span.get("end")
        else:
            start, end = getattr(span, "start", None), getattr(span, "end", None)
        if isinstance(start, int) and isinstance(end, int):
            result.append((start, end))
    return result


def _occurrence_spans(text: str, quotes: list[str]) -> list[Span]:
    spans: list[Span] = []
    for quote in quotes:
        spans.extend(occurrences(text, quote))
    return spans


def _rate(part: int, whole: int) -> float | None:
    return round(part / whole, 4) if whole else None


def _pred_claims(prediction: dict[str, Any]) -> list[dict[str, Any]]:
    claims = []
    for item in prediction.get("items") or []:
        if item.get("provenance") != "client_request":
            continue
        if item.get("status") not in ("confirmed", "unclear"):
            continue
        key = str(item.get("key", ""))
        if key.startswith(("vague:", "conflict:")):
            continue
        claims.append(item)
    return claims


def match_claims(text: str, label_claims: list[dict[str, Any]], prediction: dict[str, Any]):
    predicted = _pred_claims(prediction)
    label_spans = [
        _occurrence_spans(text, list(claim.get("quotes") or [])) for claim in label_claims
    ]
    candidates: list[tuple[int, int, int]] = []
    for pi, item in enumerate(predicted):
        pred_spans = _spans(item.get("spans"))
        for li, label in enumerate(label_claims):
            if item.get("category") != label.get("category"):
                continue
            shared = max(
                (overlap(p, q) for p in pred_spans for q in label_spans[li]),
                default=0,
            )
            if shared > 0:
                candidates.append((shared, pi, li))
    # Greedy one-to-one matching, largest overlap first, then stable by index.
    candidates.sort(key=lambda c: (-c[0], c[1], c[2]))
    used_pred: set[int] = set()
    used_label: set[int] = set()
    pairs: list[tuple[int, int]] = []
    for _shared, pi, li in candidates:
        if pi in used_pred or li in used_label:
            continue
        used_pred.add(pi)
        used_label.add(li)
        pairs.append((pi, li))
    return predicted, pairs


def score_claims(case: dict[str, Any], prediction: dict[str, Any]) -> dict[str, Any]:
    text = case["text"]
    labels = list(case.get("claims") or [])
    predicted, pairs = match_claims(text, labels, prediction)
    matched_pred = {pi for pi, _ in pairs}
    correct_status = sum(
        1 for pi, li in pairs if predicted[pi].get("status") == labels[li].get("status")
    )
    false_confirmed = sum(
        1
        for pi, item in enumerate(predicted)
        if item.get("status") == "confirmed"
        and not any(pi == mp and labels[li].get("status") == "confirmed" for mp, li in pairs)
    )
    confirmed = sum(1 for item in predicted if item.get("status") == "confirmed")
    return {
        "labels": len(labels),
        "predicted": len(predicted),
        "matched": len(pairs),
        "correct_status": correct_status,
        "confirmed_predicted": confirmed,
        "false_confirmed": false_confirmed,
        "matched_pred_indices": sorted(matched_pred),
        "matched_label_indices": sorted(li for _, li in pairs),
    }


def score_evidence(case: dict[str, Any], prediction: dict[str, Any]) -> dict[str, Any]:
    text = case["text"]
    valid_items = 0
    checked_items = 0
    valid_spans = 0
    total_spans = 0
    invalid_quotes = 0
    missing_with_quotes = 0
    for item in prediction.get("items") or []:
        spans = _spans(item.get("spans"))
        bad_quotes = int(item.get("invalid_quotes") or 0)
        if item.get("status") == "missing":
            if spans or bad_quotes:
                missing_with_quotes += 1
            continue
        if item.get("status") not in ("confirmed", "unclear"):
            continue
        checked_items += 1
        good = 0
        for start, end in spans:
            total_spans += 1
            if 0 <= start < end <= len(text) and text[start:end].strip():
                good += 1
                valid_spans += 1
        total_spans += bad_quotes
        invalid_quotes += bad_quotes
        if spans and bad_quotes == 0 and good == len(spans):
            valid_items += 1
    return {
        "items_checked": checked_items,
        "items_valid": valid_items,
        "spans_total": total_spans,
        "spans_valid": valid_spans,
        "invalid_quotes": invalid_quotes,
        "missing_items_with_quotes": missing_with_quotes,
    }


def _norm_term(value: str) -> str:
    return " ".join(value.lower().strip(' ".,:;!?()[]').split())


def _terms_match(predicted: str, label: str) -> bool:
    a, b = _norm_term(predicted), _norm_term(label)
    if not a or not b:
        return False
    if a == b:
        return True
    if min(len(a), len(b)) < 3:
        return False
    return a in b or b in a


def score_vague(case: dict[str, Any], prediction: dict[str, Any]) -> dict[str, Any]:
    text = case["text"]
    labels = list(case.get("vague_terms") or [])
    predicted: list[str] = []
    for item in prediction.get("items") or []:
        if not str(item.get("key", "")).startswith("vague:"):
            continue
        spans = _spans(item.get("spans"))
        if spans:
            start, end = spans[0]
            if 0 <= start < end <= len(text):
                predicted.append(text[start:end])
    used: set[int] = set()
    matched = 0
    for predicted_term in predicted:
        for index, label in enumerate(labels):
            if index in used:
                continue
            if _terms_match(predicted_term, label):
                used.add(index)
                matched += 1
                break
    return {
        "labels": len(labels),
        "predicted": len(predicted),
        "matched": matched,
        "predicted_terms": predicted,
    }


def _missing_ids(prediction: dict[str, Any]) -> set[str]:
    ids: set[str] = set()
    for item in prediction.get("items") or []:
        if item.get("status") != "missing":
            continue
        concept = item.get("concept_id")
        if concept:
            ids.add(str(concept))
            continue
        key = str(item.get("key", ""))
        if key.startswith("missing:"):
            ids.add(key.split(":", 1)[1])
    return ids


def score_missing(case: dict[str, Any], prediction: dict[str, Any]) -> dict[str, Any]:
    labels = set(case.get("missing") or [])
    predicted = _missing_ids(prediction)
    return {
        "labels": len(labels),
        "predicted": len(predicted),
        "matched": len(labels & predicted),
        "missing_ids": sorted(labels - predicted),
    }


def _concept_of_question(question: dict[str, Any], items_by_key: dict[str, dict[str, Any]]) -> str:
    key = str(question.get("item_key", ""))
    item = items_by_key.get(key)
    if item and item.get("concept_id"):
        return str(item["concept_id"])
    if key.startswith("missing:"):
        return key.split(":", 1)[1]
    return key


def top_five(prediction: dict[str, Any]) -> list[dict[str, Any]]:
    items_by_key = {
        str(item.get("key")): item for item in prediction.get("items") or [] if item.get("key")
    }
    questions = sorted(prediction.get("questions") or [], key=lambda q: q.get("rank", 10**9))
    first = [q for q in questions if q.get("bucket") == "ask_first"][:5]
    enriched = []
    for question in first:
        copy = dict(question)
        copy["concept_id"] = _concept_of_question(question, items_by_key)
        enriched.append(copy)
    return enriched


def score_questions(case: dict[str, Any], prediction: dict[str, Any]) -> dict[str, Any]:
    labels = set(case.get("must_ask") or [])
    five = top_five(prediction)
    top_ids = {q["concept_id"] for q in five}
    return {
        "labels": len(labels),
        "top5_matched": len(labels & top_ids),
        "top5_size": len(five),
        "top5_ids": sorted(top_ids),
        "must_ask_missed": sorted(labels - top_ids),
    }


def _side_spans(side: dict[str, Any]) -> list[Span]:
    return _spans(side.get("spans")) if isinstance(side, dict) else []


def _conflict_matches(
    text: str, label: dict[str, Any], predicted: dict[str, Any], request_text: str | None
) -> bool:
    expected_nature = label.get("nature")
    if expected_nature and predicted.get("nature") != expected_nature:
        return False
    if request_text is None:
        return False
    quotes = list(label.get("quotes") or [])
    if len(quotes) != 2:
        return False
    first = occurrences(request_text, quotes[0])
    second = occurrences(request_text, quotes[1])
    side_a = _side_spans(predicted.get("side_a") or {})
    side_b = _side_spans(predicted.get("side_b") or {})

    def touches(side_spans: list[Span], occ: list[Span]) -> bool:
        return any(overlap(p, q) > 0 for p in side_spans for q in occ)

    return (touches(side_a, first) and touches(side_b, second)) or (
        touches(side_a, second) and touches(side_b, first)
    )


def score_conflicts(case: dict[str, Any], prediction: dict[str, Any]) -> dict[str, Any]:
    text = case["text"]
    labels = list(case.get("conflicts") or [])
    predicted = list(prediction.get("conflicts") or [])
    used_labels: set[int] = set()
    used_preds: set[int] = set()
    for pi, conflict in enumerate(predicted):
        for li, label in enumerate(labels):
            if li in used_labels:
                continue
            if _conflict_matches(text, label, conflict, text):
                used_labels.add(li)
                used_preds.add(pi)
                break
    return {
        "expected": len(labels),
        "found": len(used_labels),
        "predicted": len(predicted),
        "false_alarms": len(predicted) - len(used_preds),
        "near_miss": bool(case.get("near_miss", False)),
        "predicted_natures": [str(c.get("nature")) for c in predicted],
    }


def score_case(
    case: dict[str, Any], prediction: dict[str, Any], *, check_conflicts: bool = False
) -> dict[str, Any]:
    meta = prediction.get("meta") or {}
    metrics = meta.get("metrics") or {}
    result: dict[str, Any] = {
        "state": prediction.get("state"),
        "limited_reason": prediction.get("limited_reason"),
        "duration_ms": metrics.get("duration_ms"),
        "model_calls": metrics.get("model_calls"),
        "claims": score_claims(case, prediction),
        "evidence": score_evidence(case, prediction),
        "vague": score_vague(case, prediction),
        "missing": score_missing(case, prediction),
        "questions": score_questions(case, prediction),
    }
    if check_conflicts:
        result["conflicts"] = score_conflicts(case, prediction)
    return result


def _p95(values: list[float]) -> float | None:
    if not values:
        return None
    ordered = sorted(values)
    index = max(0, min(len(ordered) - 1, int(0.95 * len(ordered) + 0.999999) - 1))
    return round(ordered[index], 1)


def aggregate(scores: list[dict[str, Any]], *, check_conflicts: bool = False) -> dict[str, Any]:
    def total(section: str, key: str) -> int:
        return sum(int(score[section][key]) for score in scores)

    claims = {
        "labels": total("claims", "labels"),
        "predicted": total("claims", "predicted"),
        "matched": total("claims", "matched"),
        "correct_status": total("claims", "correct_status"),
    }
    evidence = {
        "items_checked": total("evidence", "items_checked"),
        "items_valid": total("evidence", "items_valid"),
        "spans_total": total("evidence", "spans_total"),
        "spans_valid": total("evidence", "spans_valid"),
        "invalid_quotes": total("evidence", "invalid_quotes"),
        "missing_items_with_quotes": total("evidence", "missing_items_with_quotes"),
    }
    vague = {
        "labels": total("vague", "labels"),
        "predicted": total("vague", "predicted"),
        "matched": total("vague", "matched"),
    }
    missing = {
        "labels": total("missing", "labels"),
        "predicted": total("missing", "predicted"),
        "matched": total("missing", "matched"),
    }
    questions = {
        "labels": total("questions", "labels"),
        "top5_matched": total("questions", "top5_matched"),
    }
    confirmed = total("claims", "confirmed_predicted")
    false_confirmed = total("claims", "false_confirmed")
    states = [score["state"] for score in scores]
    durations = [
        float(score["duration_ms"]) for score in scores if score.get("duration_ms") is not None
    ]
    summary: dict[str, Any] = {
        "cases": len(scores),
        "states": {
            "done": states.count("done"),
            "done_limited": states.count("done_limited"),
            "failed": states.count("failed"),
        },
        "claims": {
            **claims,
            "precision": _rate(claims["matched"], claims["predicted"]),
            "recall": _rate(claims["matched"], claims["labels"]),
            "status_accuracy": _rate(claims["correct_status"], claims["matched"]),
        },
        "false_confirmed": {
            "false": false_confirmed,
            "confirmed": confirmed,
            "rate": _rate(false_confirmed, confirmed),
        },
        "evidence": {
            **evidence,
            "item_validity": _rate(evidence["items_valid"], evidence["items_checked"]),
            "span_validity": _rate(evidence["spans_valid"], evidence["spans_total"]),
        },
        "vague_terms": {
            **vague,
            "precision": _rate(vague["matched"], vague["predicted"]),
            "recall": _rate(vague["matched"], vague["labels"]),
        },
        "missing_decisions": {
            **missing,
            "precision": _rate(missing["matched"], missing["predicted"]),
            "recall": _rate(missing["matched"], missing["labels"]),
        },
        "must_ask_top5": {
            **questions,
            "recall": _rate(questions["top5_matched"], questions["labels"]),
        },
        "time_ms": {
            "p50": _p95(durations)
            if len(durations) < 2
            else sorted(round(x, 1) for x in durations)[len(durations) // 2],
            "p95": _p95(durations),
        },
    }
    if check_conflicts:
        conflict_scores = [score["conflicts"] for score in scores]
        expected = sum(c["expected"] for c in conflict_scores)
        found = sum(c["found"] for c in conflict_scores)
        false_alarms = sum(c["false_alarms"] for c in conflict_scores)
        near_misses = sum(1 for c in conflict_scores if c["near_miss"])
        near_miss_flagged = sum(
            1 for c in conflict_scores if c["near_miss"] and c["false_alarms"] > 0
        )
        summary["conflicts"] = {
            "expected": expected,
            "found": found,
            "recall": _rate(found, expected),
            "false_alarms": false_alarms,
            "predicted": sum(c["predicted"] for c in conflict_scores),
            "near_misses": near_misses,
            "near_misses_flagged": near_miss_flagged,
            "false_alarm_rate": _rate(near_miss_flagged, near_misses),
        }
    return summary
