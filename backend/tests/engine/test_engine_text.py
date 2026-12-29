from datetime import date

import pytest

from app.pipeline.evidence import locate
from app.pipeline.lexicon import date_hint, find_vague
from app.pipeline.support import code_check
from app.schemas.enums import MatchKind, Support


def terms(text, received_on=None):
    return [h.term for h in find_vague(text, received_on)]


@pytest.mark.parametrize(
    "text",
    [
        "Website for Modern Crumb",
        "Website for Simple Solutions Ltd",
        "It must load fast, under 2 seconds",
        "I would like Home and Contact pages",
    ],
)
def test_no_false_alarms(text):
    assert terms(text) == []


def test_vague_terms_found():
    assert terms(
        "Need something simple and professional, nothing too fancy, at a reasonable price."
    ) == ["simple", "professional", "fancy", "reasonable"]
    assert terms("Build a modern website quickly.") == ["modern", "quickly"]
    assert terms("We need an app like Uber for dog walkers.") == ["like Uber"]
    assert terms("The content will be provided.") == ["will be provided"]
    assert terms("class bookings n stuff") == ["n stuff"]


def sliced(quote, text):
    span = locate(quote, text)
    assert span is not None
    return text[span.start : span.end], span.match_kind


def test_exact_with_emoji_rupee_and_newlines():
    text = "Hi 👋🎂\nBudget is ₹40,000.\n\nThanks"
    span = locate("Budget is ₹40,000", text)
    assert (span.start, span.end) == (6, 23)
    assert span.match_kind is MatchKind.EXACT


def test_tolerant_maps_back_to_original():
    text = "🎂 We’ll  need\nthe “Home” page – soon"
    piece, kind = sliced('we\'ll need the "home" page - SOON', text)
    assert piece == "We’ll  need\nthe “Home” page – soon"
    assert kind is MatchKind.TOLERANT


def test_near_match_returns_the_clients_words():
    text = "Customers should be able to order cakes online."
    piece, kind = sliced("Customers should be able to order cake online", text)
    assert kind is MatchKind.NEAR
    assert piece == "Customers should be able to order cakes online"


@pytest.mark.parametrize(
    "quote,text",
    [
        ("Our total budget is ₹45,000", "Our total budget is ₹40,000"),
        ("Payment by card please", "We only take cash"),
        ("we do need a user login system", "we do not need a user login system"),
        ("", "text"),
    ],
)
def test_quotes_that_must_not_match(quote, text):
    assert locate(quote, text) is None


def test_repeated_phrase_takes_first_whole_word():
    text = "repay later, pay now, pay now"
    assert locate("pay", text).start == 13
    assert locate("pay now", text).start == 13


@pytest.mark.parametrize(
    "statement,quote,expected",
    [
        ("A website is needed.", "Build a website", Support.SUPPORTED),
        ("A five-page website is needed.", "Build a website", Support.PARTIAL),
        ("The site has 5 pages.", "five pages", Support.SUPPORTED),
        ("The budget is ₹40,000.", "budget is 40,000", Support.PARTIAL),
        ("Launch is in March.", "launch in spring", Support.PARTIAL),
        ("Payment uses Stripe.", "take payments", Support.PARTIAL),
    ],
)
def test_code_support_check(statement, quote, expected):
    assert code_check(statement, [quote]) is expected


def test_date_hints():
    tuesday = date(2026, 12, 29)
    assert (
        date_hint("by next Friday", tuesday) == "Read as Fri 8 Jan 2027 based on the date received"
    )
    assert date_hint("tomorrow", tuesday) == "Read as Wed 30 Dec 2026 based on the date received"
    assert "12 Jan 2027" in date_hint("in two weeks", tuesday)
    assert date_hint("next Friday", None) is None
    assert terms("Need it by next Friday") == ["next Friday"]
    assert terms("Need it by next Friday", tuesday) == []
