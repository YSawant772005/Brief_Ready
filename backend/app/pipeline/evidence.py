"""Step 3: find each quote in the original text (Evidence Lock, check 1).

Positions are code points, which is what Python string indexes already are.
"""

import re

from rapidfuzz import fuzz

from app.pipeline.text import is_negated
from app.schemas.enums import MatchKind
from app.schemas.pipeline import Span

NEAR_SCORE = 92
NEAR_MIN_LENGTH = 12
_FOLD = str.maketrans(
    {"‘": "'", "’": "'", "‚": "'", "“": '"', "”": '"', "„": '"', "–": "-", "—": "-", "‐": "-"}
)


def _normalise(text: str) -> tuple[str, list[int]]:
    """Folded text plus, for each of its characters, the position in the original."""
    chars: list[str] = []
    positions: list[int] = []
    for index, char in enumerate(text):
        if char.isspace():
            if chars and chars[-1] == " ":
                continue
            folded = " "
        else:
            folded = char.translate(_FOLD).casefold()
        chars.extend(folded)
        positions.extend([index] * len(folded))
    return "".join(chars), positions


def _cuts_a_word(text: str, start: int, end: int) -> bool:
    left = start > 0 and text[start - 1].isalnum() and text[start].isalnum()
    right = end < len(text) and text[end - 1].isalnum() and text[end].isalnum()
    return left or right


def _find_whole(text: str, quote: str) -> int:
    """Prefer an occurrence that does not start or end inside a word."""
    index = first = text.find(quote)
    while index >= 0:
        if not _cuts_a_word(text, index, index + len(quote)):
            return index
        index = text.find(quote, index + 1)
    return first


def _digits(text: str) -> list[str]:
    return re.findall(r"\d+", text)


def _near(text: str, quote: str) -> tuple[int, int] | None:
    found = fuzz.partial_ratio_alignment(quote, text, score_cutoff=NEAR_SCORE)
    if found is None or len(quote) > len(text):
        return None
    start, end = found.dest_start, found.dest_end
    while start > 0 and text[start - 1].isalnum() and text[start].isalnum():
        start -= 1
    while end < len(text) and text[end - 1].isalnum() and text[end].isalnum():
        end += 1
    piece = text[start:end]
    if _digits(piece) != _digits(quote) or is_negated(piece) != is_negated(quote):
        return None
    return start, end


def locate(quote: str, text: str) -> Span | None:
    quote = quote.strip()
    if not quote:
        return None
    index = _find_whole(text, quote)
    if index >= 0:
        return Span(start=index, end=index + len(quote), match_kind=MatchKind.EXACT)
    folded, positions = _normalise(text)
    wanted = _normalise(quote)[0].strip()
    index = _find_whole(folded, wanted)
    if index >= 0:
        bounds, kind = (index, index + len(wanted)), MatchKind.TOLERANT
    else:
        near = _near(folded, wanted) if len(wanted) >= NEAR_MIN_LENGTH else None
        if near is None:
            return None
        bounds, kind = near, MatchKind.NEAR
    start, end = positions[bounds[0]], positions[bounds[1] - 1] + 1
    while start < end and text[start].isspace():
        start += 1
    while end > start and text[end - 1].isspace():
        end -= 1
    return Span(start=start, end=end, match_kind=kind) if end > start else None
