"""Step 1: find vague wording and relative dates."""

import re
from dataclasses import dataclass
from datetime import date, timedelta

from app.knowledge.loader import VagueClass, load_vague_classes
from app.pipeline.text import NUMBER_WORDS, in_proper_name, sentence_around

_WEEKDAYS = ("monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday")
_COUNT = "|".join(["a", r"\d+", *NUMBER_WORDS])
_RELATIVE_DATE = re.compile(
    rf"\b(?:today|tomorrow|(?:next|this) (?:{'|'.join(_WEEKDAYS)}|week|month)"
    rf"|in (?P<count>{_COUNT}) (?P<unit>day|week)s?)\b",
    re.IGNORECASE,
)
_MEASURES = {
    "speed": re.compile(r"\d+(?:\.\d+)?\s*(?:ms|milliseconds?|s|secs?|seconds?)\b", re.IGNORECASE),
    "time": re.compile(
        r"\b\d+\s*(?:days?|weeks?|months?)\b|\b\d{1,2}(?:st|nd|rd|th)?\s+"
        r"(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b",
        re.IGNORECASE,
    ),
    "money": re.compile(r"(?:[₹$€£]|\brs\.?|\binr\b|\busd\b)\s*\d", re.IGNORECASE),
}
_COUNT_AFTER = re.compile(r"\s*\(?\s*\d")

RELATIVE_DATE_CLASS = VagueClass(
    id="relative_date",
    category=load_vague_classes()[1].category,
    decision="deadline",
    follow_up="Which calendar date do you mean?",
    reason='"{term}" depends on when the message was sent.',
    measured=None,
    patterns=(),
)


@dataclass(frozen=True)
class VagueHit:
    hit_id: str
    start: int
    end: int
    term: str
    cls: VagueClass


def _is_measured(text: str, start: int, end: int, kind: str | None) -> bool:
    if kind is None:
        return False
    if kind == "quantity":
        return _COUNT_AFTER.match(text, end) is not None
    left, right = sentence_around(text, start, end)
    return _MEASURES[kind].search(text[left:right]) is not None


def find_vague(text: str, received_on: date | None = None) -> list[VagueHit]:
    """Relative dates count as vague only when the date received is unknown."""
    found: list[tuple[int, int, VagueClass]] = []
    for cls in load_vague_classes():
        for pattern, _ in cls.patterns:
            for match in pattern.finditer(text):
                start, end = match.span()
                if not in_proper_name(text, start, end) and not _is_measured(
                    text, start, end, cls.measured
                ):
                    found.append((start, end, cls))
    if received_on is None:
        found += [(*m.span(), RELATIVE_DATE_CLASS) for m in _RELATIVE_DATE.finditer(text)]
    hits: list[VagueHit] = []
    last_end = 0
    for start, end, cls in sorted(found, key=lambda f: (f[0], -f[1])):
        if start >= last_end:
            hits.append(VagueHit(f"v{len(hits) + 1}", start, end, text[start:end], cls))
            last_end = end
    return hits


def _read_date(match: re.Match[str], received_on: date) -> date | None:
    phrase = match.group(0).lower()
    if phrase == "today":
        return received_on
    if phrase == "tomorrow":
        return received_on + timedelta(days=1)
    if match.group("count"):
        raw = match.group("count").lower()
        count = 1 if raw == "a" else int(NUMBER_WORDS.get(raw, raw))
        days = 7 if match.group("unit").lower() == "week" else 1
        if count * days > 3650:
            return None
        return received_on + timedelta(days=count * days)
    which, name = phrase.split()
    if name not in _WEEKDAYS:
        return None
    monday = received_on - timedelta(days=received_on.weekday())
    day = monday + timedelta(days=_WEEKDAYS.index(name), weeks=1 if which == "next" else 0)
    return day if day >= received_on else day + timedelta(weeks=1)


def date_hint(text: str, received_on: date | None) -> str | None:
    if received_on is None:
        return None
    for match in _RELATIVE_DATE.finditer(text):
        if day := _read_date(match, received_on):
            return f"Read as {day:%a} {day.day} {day:%b %Y} based on the date received"
    return None
