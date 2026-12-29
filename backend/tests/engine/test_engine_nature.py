from app.schemas.enums import Category, ConflictNature, ItemStatus, UnclearReason

from .conftest import FakeLLM, claim


def by_reason(result, reason):
    return [i for i in result.items if i.reason_code is reason]


async def test_tension_keeps_underlying_claims(run):
    text = "Make it simple but feature-rich."
    llm = FakeLLM(
        [
            claim("design", "It should be simple.", "simple", concept="design_style"),
            claim("feature", "It should be feature-rich.", "feature-rich"),
        ],
        pairs=[("c1", "c2", "tension")],
    )
    result = await run(text, llm)
    statuses = {
        i.statement: i.status for i in result.items if i.provenance.value == "client_request"
    }
    assert statuses["It should be simple."] is ItemStatus.UNCLEAR  # "simple" is a vague term
    assert statuses["It should be feature-rich."] is ItemStatus.CONFIRMED
    tensions = by_reason(result, UnclearReason.TENSION)
    assert len(tensions) == 1
    assert tensions[0].importance == 3
    assert len(result.conflicts) == 1
    assert result.conflicts[0].nature is ConflictNature.POSSIBLE_CONTRADICTION
    q = next(q for q in result.questions if q.item_key == tensions[0].key)
    assert q.score_parts.bonus == 2 and q.score_parts.importance == 3
    assert "Which matters more" in q.text


async def test_schedule_risk_keeps_dates_and_flags_the_risk(run):
    text = "Launch in 10 days, but content will arrive after 15 days."
    llm = FakeLLM(
        [
            claim(
                "timeline",
                "Launch in 10 days.",
                "Launch in 10 days",
                concept="deadline",
                value=("duration", "10 days"),
            ),
            claim(
                "content",
                "Content will arrive after 15 days.",
                "content will arrive after 15 days",
                value=("duration", "15 days"),
            ),
        ],
        project_type="website",
        type_quotes=["Launch"],
        pairs=[("c1", "c2", "schedule_risk")],
    )
    result = await run(text, llm)
    by_statement = {i.statement: i for i in result.items if i.provenance.value == "client_request"}
    # Underlying claims are not collapsed into a "conflicting" item; each keeps its own status.
    assert by_statement["Content will arrive after 15 days."].status is ItemStatus.CONFIRMED
    assert by_statement["Launch in 10 days."].reason_code is UnclearReason.VAGUE_TERM
    assert not by_reason(result, UnclearReason.CONFLICTING)
    risks = by_reason(result, UnclearReason.SCHEDULE_RISK)
    assert len(risks) == 1 and risks[0].category is Category.TIMELINE
    assert risks[0].reason_text.startswith("The launch is planned before the content arrives")
    assert result.conflicts[0].nature is ConflictNature.SCHEDULE_RISK
    q = next(q for q in result.questions if q.item_key == risks[0].key)
    assert q.score_parts.importance == 5 and q.score_parts.bonus == 4


async def test_schedule_risk_found_by_code_even_if_model_silent(run):
    text = "Launch in 10 days, but content will arrive after 15 days."
    llm = FakeLLM(
        [
            claim(
                "timeline",
                "Launch in 10 days.",
                "Launch in 10 days",
                concept="deadline",
                value=("duration", "10 days"),
            ),
            claim(
                "content",
                "Content will arrive after 15 days.",
                "content will arrive after 15 days",
                value=("duration", "15 days"),
            ),
        ],
        project_type="website",
        type_quotes=["Launch"],
        pairs=[],
    )
    result = await run(text, llm)
    assert by_reason(result, UnclearReason.SCHEDULE_RISK)


async def test_contradiction_replaces_both_into_one_unclear(run):
    text = "We want 5 pages. We want 3 pages."
    llm = FakeLLM(
        [
            claim(
                "deliverable",
                "It should have 5 pages.",
                "5 pages",
                concept="page_list",
                value=("count", "5"),
            ),
            claim(
                "deliverable",
                "It should have 3 pages.",
                "3 pages",
                concept="page_list",
                value=("count", "3"),
            ),
        ],
        pairs=[("c1", "c2", "conflict")],
    )
    result = await run(text, llm)
    assert len(by_reason(result, UnclearReason.CONFLICTING)) == 1
    c = by_reason(result, UnclearReason.CONFLICTING)[0]
    assert c.importance is not None
    assert not [
        i for i in result.items if i.concept_id == "page_list" and i.status is ItemStatus.MISSING
    ]
    assert result.conflicts[0].nature is ConflictNature.CONTRADICTION


async def test_official_example_keeps_shop_and_payments_confirmed(run):
    text = "Build a modern e-commerce website quickly. It should have online payments and delivery."
    llm = FakeLLM(
        [
            claim("deliverable", "An e-commerce website is needed.", "an e-commerce website"),
            claim("design", "It should look modern.", "modern", concept="design_style"),
            claim("timeline", "It should be built quickly.", "quickly", concept="deadline"),
            claim(
                "feature",
                "Online payments are wanted.",
                "online payments",
                concept="online_payments",
            ),
            claim("feature", "Delivery is wanted.", "delivery", concept="delivery_options"),
        ],
        project_type="ecommerce",
        type_quotes=["e-commerce website"],
    )
    result = await run(text, llm)
    confirmed = {i.statement for i in result.items if i.status is ItemStatus.CONFIRMED}
    assert "Online payments are wanted." in confirmed
    assert "Delivery is wanted." in confirmed
    assert "An e-commerce website is needed." in confirmed
    unclear_reasons = {i.reason_code for i in result.items if i.status is ItemStatus.UNCLEAR}
    assert UnclearReason.VAGUE_TERM in unclear_reasons
    missing_concepts = {i.concept_id for i in result.items if i.status is ItemStatus.MISSING}
    assert "product_catalogue" in missing_concepts
    # Nothing discovered from the graph is ever Confirmed.
    assert not [
        i
        for i in result.items
        if i.status is ItemStatus.CONFIRMED and i.provenance.value == "decision_graph"
    ]
