from datetime import date

from app.config import get_settings
from app.pipeline import runner
from app.schemas.enums import Bucket, ItemStatus, ProjectType, Provenance, RunState, UnclearReason

from .conftest import DEMO, FakeLLM, bakery_llm, claim

T1 = "Build a modern website quickly."


def by_status(result, status):
    return [i for i in result.items if i.status is status]


def top_five(result):
    concept = {i.key: i.concept_id for i in result.items}
    return [
        (concept[q.item_key], q.score) for q in result.questions if q.bucket is Bucket.ASK_FIRST
    ]


def t1_llm(**kwargs):
    return FakeLLM(
        [claim("deliverable", "A website is needed.", "Build a", "website")],
        project_type="website",
        type_quotes=["website"],
        **kwargs,
    )


async def test_worked_example(run):
    stages = []
    result = await run(T1, t1_llm(), stages=stages)
    assert stages == [RunState.EXTRACTING, RunState.VERIFYING, RunState.DISCOVERING]
    assert result.state is RunState.DONE
    assert [i.statement for i in by_status(result, ItemStatus.CONFIRMED)] == [
        "A website is needed."
    ]
    assert len(by_status(result, ItemStatus.UNCLEAR)) == 2
    assert len(by_status(result, ItemStatus.MISSING)) == 15
    assert top_five(result) == [
        ("purpose", 23),
        ("page_list", 23),
        ("feature_list", 19),
        ("deadline", 17),
        ("text_owner", 14),
    ]
    texts = {q.item_key: q for q in result.questions}
    assert "missing:image_owner" not in texts
    assert "photos" in texts["missing:text_owner"].text
    modern = next(i for i in result.items if "modern" in i.statement)
    assert modern.reason_text == '"modern" can mean different things to different people.'
    assert texts[modern.key].text.startswith('You mentioned "modern". Which two or three sites')


async def test_bakery_demo(run):
    result = await run(DEMO, bakery_llm())
    confirmed = by_status(result, ItemStatus.CONFIRMED)
    unclear = by_status(result, ItemStatus.UNCLEAR)
    assert len(confirmed) == 5
    assert sorted(i.reason_code for i in unclear) == sorted(
        [
            UnclearReason.VAGUE_TERM,
            UnclearReason.VAGUE_TERM,
            UnclearReason.TENTATIVE,
            UnclearReason.CONFLICTING,
            UnclearReason.MENTIONED_NOT_RESOLVED,
        ]
    )
    assert len(by_status(result, ItemStatus.MISSING)) == 19
    assert top_five(result) == [
        ("payment_methods", 23),
        ("purpose", 19),
        ("product_catalogue", 18),
        ("delivery_options", 18),
        ("deadline", 17),
    ]
    pages = next(i for i in confirmed if i.concept_id == "page_list")
    assert pages.value_text == "3"
    assert pages.replaces_text == "have 5 pages"
    assert len(result.conflicts) == 1
    assert result.conflicts[0].side_a.statement != result.conflicts[0].side_b.statement
    assert not result.blocked
    for item in result.items:
        for span in item.spans:
            assert 0 <= span.start < span.end <= len(DEMO)


def dates_llm(second_line, verdict):
    return FakeLLM(
        [
            claim(
                "timeline",
                "Launch must be 1 March.",
                "Launch must be 1 March",
                concept="deadline",
                value=("date", "1 March"),
            ),
            claim(
                "timeline",
                second_line + ".",
                second_line,
                concept="deadline",
                value=("date", "April"),
            ),
        ],
        pairs=[("c1", "c2", verdict)],
    )


async def test_t5_conflict_even_if_model_says_change_of_mind_without_cue(run):
    text = "Launch must be 1 March. We have until the end of April."
    result = await run(text, dates_llm("We have until the end of April", "change_of_mind"))
    assert not by_status(result, ItemStatus.CONFIRMED)
    (item,) = [i for i in result.items if i.reason_code is UnclearReason.CONFLICTING]
    assert len(result.conflicts) == 1
    question = next(q for q in result.questions if q.item_key == item.key)
    assert question.score_parts.bonus == 4
    assert "1 March" in question.text and "April" in question.text


async def test_t6_change_of_mind(run):
    text = "Let's do 5 pages. Actually 3 pages is enough."
    llm = FakeLLM(
        [
            claim(
                "deliverable",
                "5 pages.",
                "Let's do 5 pages",
                concept="page_list",
                value=("count", "5"),
            ),
            claim(
                "deliverable",
                "3 pages is enough.",
                "3 pages is enough",
                concept="page_list",
                value=("count", "3"),
            ),
        ],
        pairs=[("c1", "c2", "change_of_mind")],
    )
    result = await run(text, llm)
    (item,) = by_status(result, ItemStatus.CONFIRMED)
    assert item.value_text == "3" and item.replaces_text == "Let's do 5 pages"
    assert not result.conflicts


async def test_f7_invented_quote_is_blocked(run):
    llm = t1_llm()
    llm.claims.append(claim("feature", "Payment by card.", "pay by card"))
    result = await run(T1, llm)
    (blocked,) = result.blocked
    assert blocked.reason_code == "quote_not_found"
    assert all("card" not in i.statement for i in result.items)


async def test_unsupported_is_blocked_and_partial_uses_client_words(run):
    result = await run(T1, t1_llm(support={"c1": "unsupported"}))
    assert result.blocked[0].reason_code == "unsupported"
    result = await run(T1, t1_llm(support={"c1": "partial"}))
    item = next(i for i in result.items if i.reason_code is UnclearReason.PARTIAL_SUPPORT)
    assert item.statement == "Build a … website"


async def test_f8_support_failure(run):
    llm = t1_llm(fail=("support",))
    llm.claims.append(claim("feature", "An online shop is wanted.", "website"))
    result = await run(T1, llm)
    assert "support_check_unavailable" in result.notices
    assert [i.statement for i in by_status(result, ItemStatus.CONFIRMED)] == [
        "A website is needed."
    ]
    assert any(i.reason_code is UnclearReason.NOT_VERIFIED for i in result.items)


async def test_conflict_failure_uses_code_pairs(run):
    text = "Launch must be 1 March. We have until the end of April."
    llm = dates_llm("We have until the end of April", "compatible")
    llm.fail = ("conflict",)
    result = await run(text, llm)
    assert "conflict_check_unavailable" in result.notices
    assert len(result.conflicts) == 1
    assert not by_status(result, ItemStatus.CONFIRMED)


async def assert_limited(result):
    assert result.state is RunState.DONE_LIMITED
    assert result.limited_reason
    assert not by_status(result, ItemStatus.CONFIRMED)
    assert len(by_status(result, ItemStatus.UNCLEAR)) == 2
    assert len(by_status(result, ItemStatus.MISSING)) == 15
    assert result.project_type_source == "keyword"


async def test_f5_extraction_failure_gives_limited_mode(run):
    await assert_limited(await run(T1, t1_llm(fail=("extract",))))


async def test_no_keys_gives_limited_mode(monkeypatch):
    settings = get_settings().model_copy(update={"openrouter_api_key": None, "groq_api_key": None})
    monkeypatch.setattr("app.llm.client.get_settings", lambda: settings)

    async def on_stage(_):
        pass

    await assert_limited(await runner.analyse(T1, None, on_stage))


async def test_run_timeout_gives_limited_mode(run, monkeypatch):
    settings = get_settings().model_copy(update={"run_timeout_seconds": 0})
    monkeypatch.setattr(runner, "get_settings", lambda: settings)

    class Slow(FakeLLM):
        async def complete(self, *args):
            await __import__("asyncio").sleep(1)

    await assert_limited(await run(T1, Slow([])))


async def test_t20_not_a_request(run):
    result = await run("Lunch at 1?", FakeLLM([]))
    assert result.state is RunState.DONE
    assert result.items == [] and result.questions == []
    assert "no_requirements_found" in result.notices


async def test_t14_condition_triggers_no_booking_questions(run):
    text = "If budget allows, add a booking system."
    llm = FakeLLM(
        [claim("feature", "Add a booking system if budget allows.", text[:-1],
               modality="conditional", concept="booking")]
    )  # fmt: skip
    result = await run(text, llm)
    assert not by_status(result, ItemStatus.CONFIRMED)
    assert not any((i.concept_id or "").startswith("booking_") for i in result.items)


async def test_t17_relative_date(run):
    text = "Need it by next Friday"
    llm = FakeLLM(
        [claim("timeline", "Needed by next Friday.", "by next Friday", concept="deadline")]
    )
    without = await run(text, llm)
    assert not by_status(without, ItemStatus.CONFIRMED)
    with_date = await run(text, llm, received_on=date(2026, 12, 29))
    (item,) = by_status(with_date, ItemStatus.CONFIRMED)
    assert item.date_hint == "Read as Fri 8 Jan 2027 based on the date received"


async def test_t13_exclusions_are_confirmed_and_trigger_nothing(run):
    text = "No blog, and we don't need user accounts."
    llm = FakeLLM(
        [
            claim("feature", "No blog.", "No blog", modality="negated", concept="blog"),
            claim(
                "feature",
                "We don't need user accounts.",
                "we don't need user accounts",
                modality="negated",
                concept="user_login",
            ),
        ]
    )
    result = await run(text, llm)
    assert len(by_status(result, ItemStatus.CONFIRMED)) == 2
    concepts = {i.concept_id for i in by_status(result, ItemStatus.MISSING)}
    assert not concepts & {"blog_author", "user_roles", "login_method"}


async def test_rediscover_matches_analysis_and_respects_user(run):
    result = await run(DEMO, bakery_llm())
    kept = [i for i in result.items if i.status is not ItemStatus.MISSING]
    again = runner.rediscover(DEMO, ProjectType.ECOMMERCE, kept)
    assert {i.key for i in again.missing} == {
        i.key for i in result.items if i.status is ItemStatus.MISSING
    }
    assert again.questions == result.questions

    answered = next(i for i in result.items if i.key == "missing:purpose").model_copy(
        update={"status": ItemStatus.CONFIRMED, "provenance": Provenance.USER_CONFIRMED}
    )
    dismissed = next(i for i in result.items if i.key == "missing:approver")
    after = runner.rediscover(
        DEMO,
        ProjectType.ECOMMERCE,
        [*kept, answered, dismissed],
        dismissed_keys=frozenset({dismissed.key}),
    )
    keys = {i.key for i in after.missing} | {q.item_key for q in after.questions}
    assert not keys & {"missing:purpose", "missing:approver"}
