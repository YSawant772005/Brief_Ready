"""Step 4: does the quote support the statement? (Evidence Lock, check 2)"""

import json
import re

from app.llm.client import Completion, StructuredModel
from app.llm.prompts import load_prompt
from app.llm.schemas import SupportOutput
from app.pipeline.text import is_negated, numbers, stem, words
from app.schemas.enums import Support
from app.schemas.pipeline import LocatedClaim, SupportVerdict

_MONTHS_AND_DAYS = re.compile(
    r"\b(?:january|february|march|april|june|july|august|september|october|november|december"
    r"|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b|\bMay\b",
    re.IGNORECASE,
)
_CURRENCIES = {
    "inr": re.compile(r"₹|\brs\b\.?|\binr\b|\brupees?\b", re.IGNORECASE),
    "usd": re.compile(r"\$|\busd\b|\bdollars?\b", re.IGNORECASE),
    "eur": re.compile(r"€|\beur\b|\beuros?\b", re.IGNORECASE),
    "gbp": re.compile(r"£|\bgbp\b|\bpounds?\b", re.IGNORECASE),
}
_NOT_NAMES = frozenset("the a an i client they we it this that there".split())
# Words that do not change what a statement claims. Negations are deliberately absent.
_FILLER = frozenset(
    "a an the is are be been to of for and or on in it its this that with will should must "
    "need needed want wanted require required has have there".split()
)
_STRICTNESS = {Support.SUPPORTED: 0, Support.NOT_CHECKED: 1, Support.PARTIAL: 2}


def _names(statement: str) -> set[str]:
    tokens = words(statement)
    found = set()
    for position, token in enumerate(tokens):
        if token.lower() in _NOT_NAMES or not any(c.isupper() for c in token):
            continue
        # A capital on the first word means nothing unless the next word has one too.
        if position == 0 and not (len(tokens) > 1 and tokens[1][0].isupper()):
            continue
        found.add(stem(token))
    return found


def code_check(statement: str, quotes: list[str]) -> Support:
    """PARTIAL when a number, date, currency or name is in the statement but not the quotes."""
    quoted = " ".join(quotes)
    quoted_words = {stem(w) for w in words(quoted)}
    missing_number = numbers(statement) - numbers(quoted)
    missing_date = {m.lower() for m in _MONTHS_AND_DAYS.findall(statement)} - {
        m.lower() for m in _MONTHS_AND_DAYS.findall(quoted)
    }
    missing_money = any(p.search(statement) and not p.search(quoted) for p in _CURRENCIES.values())
    missing_name = _names(statement) - quoted_words
    if missing_number or missing_date or missing_money or missing_name:
        return Support.PARTIAL
    return Support.SUPPORTED


def uses_outside_words(statement: str, quotes: list[str]) -> bool:
    quoted = " ".join(quotes)
    quoted_words = {stem(w) for w in words(quoted)}
    extra = {stem(w) for w in words(statement) if w.lower() not in _FILLER} - quoted_words
    return bool(extra) or is_negated(statement) != is_negated(quoted)


def quotes_of(claim: LocatedClaim, request_text: str) -> list[str]:
    return [request_text[s.start : s.end] for s in claim.spans]


def _norm_phrase(text: str) -> str:
    return " ".join(re.findall(r"[a-z0-9]+", text.casefold()))


def is_verbatim_support(statement: str, quotes: list[str]) -> bool:
    """True only when one contiguous exact quote directly contains the statement verbatim."""
    if len(quotes) != 1:
        return False
    if code_check(statement, quotes) is not Support.SUPPORTED:
        return False
    if uses_outside_words(statement, quotes):
        return False
    norm_stmt = _norm_phrase(statement)
    norm_quote = _norm_phrase(quotes[0])
    if not norm_stmt or not norm_quote:
        return False
    return norm_stmt == norm_quote or norm_stmt in norm_quote


def partition_for_support(
    request_text: str,
    claims: list[LocatedClaim],
    *,
    pre_verified_ids: frozenset[str] = frozenset(),
) -> tuple[dict[str, SupportVerdict], list[LocatedClaim]]:
    """Split claims into deterministically verified ($0) vs. paraphrased claims needing LLM."""
    auto: dict[str, SupportVerdict] = {}
    need_llm: list[LocatedClaim] = []
    for claim in claims:
        quotes = quotes_of(claim, request_text)
        if (
            claim.claim_id in pre_verified_ids
            and code_check(claim.raw.statement, quotes) is Support.SUPPORTED
        ):
            auto[claim.claim_id] = SupportVerdict(
                claim_id=claim.claim_id,
                support=Support.SUPPORTED,
                reason="Verified in earlier round.",
            )
        elif is_verbatim_support(claim.raw.statement, quotes):
            auto[claim.claim_id] = SupportVerdict(
                claim_id=claim.claim_id,
                support=Support.SUPPORTED,
                reason="Exact verbatim quote match.",
            )
        else:
            need_llm.append(claim)
    return auto, need_llm


async def check_support(
    llm: StructuredModel, request_text: str, claims: list[LocatedClaim]
) -> Completion[SupportOutput]:
    pairs = [
        {
            "claim_id": c.claim_id,
            "statement": c.raw.statement,
            "quotes": quotes_of(c, request_text),
        }
        for c in claims
    ]
    user = json.dumps({"pairs": pairs}, ensure_ascii=False)
    return await llm.complete("support", load_prompt("support"), user, SupportOutput)


def combine(
    request_text: str,
    claims: list[LocatedClaim],
    output: SupportOutput | None,
    *,
    auto_verdicts: dict[str, SupportVerdict] | None = None,
) -> dict[str, SupportVerdict]:
    """The stricter of the code and model results. No model answer means not checked."""
    answers = {a.claim_id: a for a in output.verdicts} if output else {}
    auto = auto_verdicts or {}
    verdicts = {}
    for claim in claims:
        if claim.claim_id in auto:
            verdicts[claim.claim_id] = auto[claim.claim_id]
            continue
        by_code = code_check(claim.raw.statement, quotes_of(claim, request_text))
        answer = answers.get(claim.claim_id)
        by_model = Support(answer.support) if answer else Support.NOT_CHECKED
        if by_model is Support.UNSUPPORTED:
            result = by_model
        else:
            result = max(by_code, by_model, key=_STRICTNESS.__getitem__)
        verdicts[claim.claim_id] = SupportVerdict(
            claim_id=claim.claim_id, support=result, reason=answer.reason if answer else ""
        )
    return verdicts
