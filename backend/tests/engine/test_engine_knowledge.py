import copy

import pytest
import yaml

from app.knowledge.loader import (
    FOLDER,
    KnowledgeError,
    build_graph,
    load_graph,
    load_vague_classes,
)
from app.schemas.enums import ProjectType

RAW = yaml.safe_load((FOLDER / "decision_graph.yaml").read_text(encoding="utf-8"))


def test_graph_loads_with_49_decisions_and_6_types():
    graph = load_graph()
    assert len(graph.decisions) == 49
    assert len(graph.types) == 6
    assert len(graph.incompatible) == 3
    assert load_vague_classes()


def test_every_decision_is_reachable_and_has_text():
    graph = load_graph()
    reached = {d for t in ProjectType for d in graph.type_decisions(t)}
    reached |= {d for c in graph.concepts.values() for d in c.triggers}
    assert reached == set(graph.decisions)
    for decision in graph.decisions.values():
        assert decision.why and decision.question
        assert decision.keywords or decision.id == "project_kind"


def test_type_inheritance():
    graph = load_graph()
    assert len(graph.type_decisions(ProjectType.WEBSITE)) == 17
    assert len(graph.type_decisions(ProjectType.ECOMMERCE)) == 26
    assert "project_kind" in graph.type_decisions(ProjectType.PROJECT)
    assert "project_kind" not in graph.type_decisions(ProjectType.WEBSITE)


@pytest.mark.parametrize(
    "change",
    [
        lambda d: d["decisions"].append(d["decisions"][0]),
        lambda d: d["decisions"][0]["unlocks"].append("nowhere"),
        lambda d: d["decisions"][4]["unlocks"].append("purpose"),
        lambda d: d["decisions"][5].update(importance=6),
        lambda d: d["project_types"]["website"]["asks"].remove("page_list"),
    ],
    ids=["duplicate", "dangling", "cycle", "importance", "unreachable"],
)
def test_broken_graphs_are_rejected(change):
    data = copy.deepcopy(RAW)
    change(data)
    with pytest.raises(KnowledgeError):
        build_graph(data)
