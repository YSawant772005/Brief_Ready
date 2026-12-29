import pytest

from app.llm.client import Completion, ModelUnavailable
from app.llm.schemas import (
    ConflictAnswer,
    ConflictOutput,
    ExtractOutput,
    SupportAnswer,
    SupportOutput,
)
from app.pipeline import runner
from app.schemas.enums import Category, Modality, ValueType
from app.schemas.pipeline import RawClaim

DEMO = (
    "Hi, I need a website for my bakery, Modern Crumb. It should look modern and have 5 pages. "
    "Customers should be able to order cakes online and pay by card on the site. Maybe a blog "
    "later. My nephew will send the photos. Budget is ₹40,000. Actually 3 pages is enough to "
    "start. We need it ASAP. Also no online payments for now, cash on pickup is fine."
)


def claim(
    category: str,
    statement: str,
    *quotes: str,
    modality: str = "firm",
    concept: str | None = None,
    value: tuple[str, str] | None = None,
) -> RawClaim:
    return RawClaim(
        category=Category(category),
        statement=statement,
        quotes=list(quotes),
        modality=Modality(modality),
        concept_id=concept,
        value_type=ValueType(value[0]) if value else None,
        value_text=value[1] if value else None,
    )


class FakeLLM:
    """Canned answers. Claim ids are c1, c2 ... in the order the claims are given."""

    def __init__(
        self,
        claims: list[RawClaim],
        project_type: str = "unknown",
        type_quotes: list[str] | None = None,
        support: dict[str, str] | None = None,
        pairs: list[tuple[str, str, str]] | None = None,
        fail: tuple[str, ...] = (),
    ) -> None:
        self.claims = claims
        self.project_type = project_type
        self.type_quotes = type_quotes or []
        self.support = support or {}
        self.pairs = pairs or []
        self.fail = fail
        self.calls: list[str] = []

    async def complete(self, name, system, user, schema):
        self.calls.append(name)
        if name in self.fail:
            raise ModelUnavailable(name)
        data: ExtractOutput | SupportOutput | ConflictOutput
        if name == "extract":
            data = ExtractOutput(
                project_type=self.project_type,
                project_type_quotes=self.type_quotes,
                claims=self.claims,
                vague_hits=[],
            )
        elif name == "support":
            data = SupportOutput(
                verdicts=[
                    SupportAnswer(
                        claim_id=f"c{i}",
                        support=self.support.get(f"c{i}", "supported"),
                        reason="",
                    )
                    for i in range(1, len(self.claims) + 1)
                ]
            )
        else:
            data = ConflictOutput(
                pairs=[
                    ConflictAnswer(claim_a=a, claim_b=b, verdict=v, explanation="")
                    for a, b, v in self.pairs
                ]
            )
        return Completion(data=data, model="fake", host="test")


@pytest.fixture
def run(monkeypatch):
    async def go(text, llm, received_on=None, stages=None):
        monkeypatch.setattr(runner, "build_llm", lambda: llm)

        async def on_stage(state):
            if stages is not None:
                stages.append(state)

        return await runner.analyse(text, received_on, on_stage)

    return go


def bakery_llm() -> FakeLLM:
    claims = [
        claim(
            "deliverable",
            "A website is needed for the bakery, Modern Crumb.",
            "I need a website for my bakery, Modern Crumb",
        ),
        claim("design", "It should look modern.", "look modern", concept="design_style"),
        claim(
            "deliverable",
            "It should have 5 pages.",
            "have 5 pages",
            concept="page_list",
            value=("count", "5"),
        ),
        claim(
            "feature",
            "Customers should be able to order cakes online.",
            "Customers should be able to order cakes online",
            concept="online_ordering",
        ),
        claim(
            "feature",
            "Customers should pay by card on the site.",
            "pay by card on the site",
            concept="online_payments",
            value=("choice", "card"),
        ),
        claim(
            "feature",
            "A blog may come later.",
            "Maybe a blog later",
            modality="tentative",
            concept="blog",
        ),
        claim(
            "content",
            "The nephew will send the photos.",
            "My nephew will send the photos",
            concept="image_owner",
        ),
        claim(
            "budget",
            "Budget is ₹40,000.",
            "Budget is ₹40,000",
            concept="budget",
            value=("money", "₹40,000"),
        ),
        claim(
            "deliverable",
            "3 pages is enough to start.",
            "3 pages is enough to start",
            concept="page_list",
            value=("count", "3"),
        ),
        claim("timeline", "It is needed ASAP.", "We need it ASAP", concept="deadline"),
        claim(
            "feature",
            "There are no online payments for now.",
            "no online payments for now",
            modality="negated",
            concept="online_payments",
        ),
    ]
    return FakeLLM(
        claims,
        project_type="ecommerce",
        type_quotes=["order cakes online"],
        pairs=[("c3", "c9", "change_of_mind"), ("c5", "c11", "conflict")],
    )
