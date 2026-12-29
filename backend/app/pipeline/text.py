"""Small text helpers shared by the pipeline steps."""

import re

_UNITS = (
    "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen "
    "fifteen sixteen seventeen eighteen nineteen twenty"
).split()
NUMBER_WORDS = {word: str(value) for value, word in enumerate(_UNITS)} | {
    "thirty": "30",
    "forty": "40",
    "fifty": "50",
    "sixty": "60",
    "seventy": "70",
    "eighty": "80",
    "ninety": "90",
    "hundred": "100",
    "thousand": "1000",
}
_MULTIPLIERS = {"k": 1_000, "lakh": 100_000, "crore": 10_000_000, "million": 1_000_000}
_NUMBER = re.compile(r"(\d+(?:,\d+)*(?:\.\d+)?)(?:\s*(k|lakh|crore|million)\b)?", re.IGNORECASE)
_WORD = re.compile(r"[^\W_]+(?:['’][^\W_]+)?")
_SENTENCE_END = re.compile(r"[.!?]+(?=\s|$)|[;\n]")
_NEGATION = re.compile(r"\b(?:no|not|never|without|none|nothing)\b|n['’]t\b", re.IGNORECASE)
_NOT_NAME_PARTS = frozenset(
    "i we you the a an website site app design look page pages shop store please".split()
)


def numbers(text: str) -> set[str]:
    found: set[str] = set()
    for digits, multiplier in _NUMBER.findall(text):
        value = float(digits.replace(",", "")) * _MULTIPLIERS.get(multiplier.lower(), 1)
        found.add(f"{value:g}" if value % 1 else str(int(value)))
    found.update(NUMBER_WORDS[w.lower()] for w in _WORD.findall(text) if w.lower() in NUMBER_WORDS)
    return found


def words(text: str) -> list[str]:
    return _WORD.findall(text)


def stem(word: str) -> str:
    word = word.lower().replace("’", "'").removesuffix("'s")
    word = NUMBER_WORDS.get(word, word)
    return word[:-1] if len(word) > 3 and word.endswith("s") and not word.endswith("ss") else word


def is_negated(text: str) -> bool:
    return _NEGATION.search(text) is not None


def contains_term(text: str, term: str) -> bool:
    body = r"\s+".join(re.escape(part) for part in term.split())
    return re.search(rf"(?<!\w){body}(?!\w)", text, re.IGNORECASE) is not None


def sentence_around(text: str, start: int, end: int) -> tuple[int, int]:
    """Bounds of the sentence or line holding text[start:end], without outer spaces."""
    left, right = 0, len(text)
    for match in _SENTENCE_END.finditer(text):
        if match.end() <= start:
            left = match.end()
        elif match.start() >= end:
            right = match.start()
            break
    while left < start and text[left].isspace():
        left += 1
    while right > end and text[right - 1].isspace():
        right -= 1
    return left, right


def in_proper_name(text: str, start: int, end: int) -> bool:
    """True for a capitalised word beside another one, as in "Modern Crumb"."""
    if not text[start].isupper():
        return False
    after = re.match(r"[ \t]+([A-Z][\w&']*)", text[end:])
    if after and after.group(1).lower() not in _NOT_NAME_PARTS:
        return True
    before = re.search(r"([A-Z][\w&']*)[ \t]+$", text[:start])
    if not before or before.group(1).lower() in _NOT_NAME_PARTS:
        return False
    return sentence_around(text, start, end)[0] != before.start(1)
