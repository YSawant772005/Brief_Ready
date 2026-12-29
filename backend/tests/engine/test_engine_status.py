import pytest
from hypothesis import given
from hypothesis import strategies as st

from app.pipeline.status import Facts, Result, decide
from app.schemas.enums import BlockedReason, Modality, Support, UnclearReason

OK = {"located": True, "modality": Modality.FIRM, "support": Support.SUPPORTED}


@pytest.mark.parametrize(
    "change,result,reason",
    [
        ({"located": False}, Result.BLOCKED, BlockedReason.QUOTE_NOT_FOUND),
        ({"modality": Modality.BACKGROUND}, Result.CONTEXT, None),
        ({"support": Support.UNSUPPORTED}, Result.BLOCKED, BlockedReason.UNSUPPORTED),
        ({"superseded": True, "in_conflict": True}, Result.HISTORY, None),
        (
            {"in_conflict": True, "modality": Modality.TENTATIVE},
            Result.UNCLEAR,
            UnclearReason.CONFLICTING,
        ),
        ({"modality": Modality.TENTATIVE}, Result.UNCLEAR, UnclearReason.TENTATIVE),
        ({"modality": Modality.CONDITIONAL}, Result.UNCLEAR, UnclearReason.CONDITIONAL),
        ({"modality": Modality.QUESTION}, Result.UNCLEAR, UnclearReason.OPEN_QUESTION),
        ({"vague": True, "support": Support.PARTIAL}, Result.UNCLEAR, UnclearReason.VAGUE_TERM),
        ({"support": Support.PARTIAL}, Result.UNCLEAR, UnclearReason.PARTIAL_SUPPORT),
        (
            {"support": Support.NOT_CHECKED, "words_outside_quote": True},
            Result.UNCLEAR,
            UnclearReason.NOT_VERIFIED,
        ),
        ({"support": Support.NOT_CHECKED}, Result.CONFIRMED, None),
        ({}, Result.CONFIRMED, None),
        ({"modality": Modality.NEGATED}, Result.CONFIRMED, None),
    ],
)
def test_every_rule_row(change, result, reason):
    verdict = decide(Facts(**{**OK, **change}))
    assert (verdict.result, verdict.reason) == (result, reason)


facts = st.builds(
    Facts,
    located=st.booleans(),
    modality=st.sampled_from(Modality),
    support=st.sampled_from(Support),
    superseded=st.booleans(),
    in_conflict=st.booleans(),
    vague=st.booleans(),
    words_outside_quote=st.booleans(),
)


@given(facts)
def test_nothing_is_confirmed_without_located_supported_firm_evidence(f):
    if decide(f).result is not Result.CONFIRMED:
        return
    assert f.located
    assert f.modality in (Modality.FIRM, Modality.NEGATED)
    assert f.support is Support.SUPPORTED or (
        f.support is Support.NOT_CHECKED and not f.words_outside_quote
    )
    assert not (f.superseded or f.in_conflict or f.vague)
