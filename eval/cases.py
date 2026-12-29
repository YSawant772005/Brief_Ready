"""Load and validate labelled evaluation cases.

Cases are YAML files written by an AI assistant unless `reviewed_by` names a person.
Labels are expected results fixed before running the system; never edit them after seeing results.
"""

from __future__ import annotations

import re
from pathlib import Path
from typing import Any

import yaml

MIN_TEXT = 10
MAX_TEXT = 6000
CATEGORIES = {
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
}
STATUSES = {"confirmed", "unclear", "missing"}
NATURES = {"contradiction", "possible_contradiction", "schedule_risk"}
REQUIRED = (
    "id",
    "title",
    "text",
    "claims",
    "vague_terms",
    "missing",
    "must_ask",
    "conflicts",
    "reviewed_by",
)


class CaseError(ValueError):
    pass


def load_case(path: Path) -> dict[str, Any]:
    try:
        data = yaml.safe_load(path.read_text(encoding="utf-8"))
    except yaml.YAMLError as error:
        raise CaseError(f"{path.name}: invalid YAML ({error})") from error
    if not isinstance(data, dict):
        raise CaseError(f"{path.name}: top level must be a mapping")
    problems = validate_case(data, path.stem)
    if problems:
        raise CaseError(f"{path.name}: " + "; ".join(problems))
    data["_file"] = path.name
    data["needs_review"] = data.get("reviewed_by") is None
    return data


def load_cases(directory: Path) -> list[dict[str, Any]]:
    paths = sorted(directory.glob("*.yaml"))
    if not paths:
        raise CaseError(f"no YAML cases in {directory}")
    cases = [load_case(path) for path in paths]
    ids = [case["id"] for case in cases]
    if len(ids) != len(set(ids)):
        raise CaseError(f"duplicate case ids in {directory}")
    return cases


def validate_case(data: dict[str, Any], stem: str | None = None) -> list[str]:
    problems: list[str] = []
    for key in REQUIRED:
        if key not in data:
            problems.append(f"missing key {key!r}")
    if problems:
        return problems

    case_id = data["id"]
    if not isinstance(case_id, str) or not re.fullmatch(r"[a-z0-9][a-z0-9_-]*", case_id):
        problems.append("id must be lowercase letters, digits, '-' or '_'")
    if stem and case_id != stem:
        problems.append(f"id {case_id!r} does not match file name {stem!r}")

    text = data["text"]
    if not isinstance(text, str):
        problems.append("text must be a string")
        return problems
    if not MIN_TEXT <= len(text) <= MAX_TEXT:
        problems.append(f"text length {len(text)} outside {MIN_TEXT}..{MAX_TEXT}")

    claims = data["claims"]
    if not isinstance(claims, list) or not claims:
        problems.append("claims must be a non-empty list")
    else:
        seen: set[str] = set()
        for index, claim in enumerate(claims):
            where = f"claims[{index}]"
            if not isinstance(claim, dict):
                problems.append(f"{where} must be a mapping")
                continue
            cid = claim.get("id")
            if not isinstance(cid, str) or not cid:
                problems.append(f"{where} needs an id")
            elif cid in seen:
                problems.append(f"duplicate claim id {cid!r}")
            else:
                seen.add(cid)
            if claim.get("category") not in CATEGORIES:
                problems.append(f"{where} has unknown category {claim.get('category')!r}")
            if claim.get("status") not in STATUSES:
                problems.append(f"{where} has unknown status {claim.get('status')!r}")
            if not isinstance(claim.get("statement"), str) or not claim["statement"].strip():
                problems.append(f"{where} needs a statement")
            quotes = claim.get("quotes")
            if not isinstance(quotes, list) or not quotes:
                problems.append(f"{where} needs at least one quote")
            else:
                for quote in quotes:
                    if not isinstance(quote, str) or not quote:
                        problems.append(f"{where} has an empty quote")
                    elif quote not in text:
                        problems.append(f"{where} quote not found exactly in text: {quote!r}")

    for key in ("vague_terms", "missing", "must_ask"):
        value = data[key]
        if not isinstance(value, list) or not all(isinstance(v, str) and v for v in value):
            problems.append(f"{key} must be a list of non-empty strings")

    conflicts = data["conflicts"]
    if not isinstance(conflicts, list):
        problems.append("conflicts must be a list")
    else:
        for index, conflict in enumerate(conflicts):
            where = f"conflicts[{index}]"
            if not isinstance(conflict, dict):
                problems.append(f"{where} must be a mapping")
                continue
            if not isinstance(conflict.get("quotes"), list) or len(conflict["quotes"]) != 2:
                problems.append(f"{where} needs exactly two quotes")
            else:
                for quote in conflict["quotes"]:
                    if not isinstance(quote, str) or quote not in text:
                        problems.append(f"{where} quote not found exactly in text: {quote!r}")
            if "nature" in conflict and conflict["nature"] not in NATURES:
                problems.append(f"{where} has unknown nature {conflict['nature']!r}")

    if "near_miss" in data and not isinstance(data["near_miss"], bool):
        problems.append("near_miss must be true or false")
    if "critical" in data and not isinstance(data["critical"], bool):
        problems.append("critical must be true or false")
    if data["reviewed_by"] is not None and not isinstance(data["reviewed_by"], str):
        problems.append("reviewed_by must be null or a person's name")
    return problems
