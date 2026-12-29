import re
from collections import Counter
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Any

import yaml

from app.knowledge.graph import FALLBACK_TYPE_DECISION, Concept, Decision, Graph, TypeNode
from app.schemas.enums import Category, ProjectType

FOLDER = Path(__file__).resolve().parent


class KnowledgeError(ValueError):
    pass


@dataclass(frozen=True)
class VagueClass:
    id: str
    category: Category
    decision: str | None
    follow_up: str
    reason: str
    measured: str | None
    patterns: tuple[tuple[re.Pattern[str], str | None], ...]


def keyword_pattern(keyword: str) -> re.Pattern[str]:
    words = r"\s+".join(re.escape(word) for word in keyword.split())
    return re.compile(rf"(?<![\w]){words}(?![\w])", re.IGNORECASE)


def _require_unique(ids: list[str], what: str) -> None:
    repeated = sorted(i for i, count in Counter(ids).items() if count > 1)
    if repeated:
        raise KnowledgeError(f"duplicate {what} ids: {repeated}")


def _require_known(ids: list[str], known: set[str], where: str) -> None:
    unknown = sorted(set(ids) - known)
    if unknown:
        raise KnowledgeError(f"dangling link in {where}: {unknown}")


def _check_cycles(decisions: dict[str, Decision]) -> None:
    done: set[str] = set()

    def visit(node: str, trail: tuple[str, ...]) -> None:
        if node in trail:
            raise KnowledgeError(f"UNLOCKS cycle: {' -> '.join((*trail, node))}")
        if node in done:
            return
        for nxt in decisions[node].unlocks:
            visit(nxt, (*trail, node))
        done.add(node)

    for decision_id in decisions:
        visit(decision_id, ())


def build_graph(data: dict[str, Any]) -> Graph:
    rows = data["decisions"]
    _require_unique([r["id"] for r in rows], "decision")
    _require_unique([r["id"] for r in data["concepts"]], "concept")
    _require_unique([r["id"] for r in rows] + [r["id"] for r in data["concepts"]], "graph")
    decisions = {
        r["id"]: Decision(
            id=r["id"],
            label=r["label"],
            category=Category(r["category"]),
            importance=int(r["importance"]),
            unlocks=tuple(r["unlocks"]),
            question=r["question"],
            why=r["why"],
            keywords=tuple(r["keywords"]),
        )
        for r in rows
    }
    concepts = {
        r["id"]: Concept(r["id"], r["label"], tuple(r["triggers"]), r.get("settles"))
        for r in data["concepts"]
    }
    types = {
        ProjectType(name): TypeNode(
            id=ProjectType(name),
            label=r["label"],
            parent=ProjectType(r["parent"]) if r["parent"] else None,
            asks=tuple(r["asks"]),
            keywords=tuple(r["keywords"]),
        )
        for name, r in data["project_types"].items()
    }
    known = set(decisions)
    for decision in decisions.values():
        if not 1 <= decision.importance <= 5:
            raise KnowledgeError(f"importance out of range: {decision.id}")
        _require_known(list(decision.unlocks), known, decision.id)
    for concept in concepts.values():
        settles = [concept.settles] if concept.settles else []
        _require_known([*concept.triggers, *settles], known, concept.id)
    for node in types.values():
        _require_known(list(node.asks), known, node.id)
    pairs = [frozenset(pair) for pair in data["incompatible"]]
    _require_known([c for pair in pairs for c in pair], set(concepts), "incompatible")
    _check_cycles(decisions)
    reachable = {FALLBACK_TYPE_DECISION}
    reachable.update(d for node in types.values() for d in node.asks)
    reachable.update(d for concept in concepts.values() for d in concept.triggers)
    if unreachable := sorted(known - reachable):
        raise KnowledgeError(f"unreachable decisions: {unreachable}")
    return Graph(
        version=str(data["version"]),
        types=types,
        type_keyword_order=tuple(ProjectType(t) for t in data["type_keyword_order"]),
        decisions=decisions,
        concepts=concepts,
        incompatible=frozenset(pairs),
    )


def _read(name: str) -> dict[str, Any]:
    data: dict[str, Any] = yaml.safe_load((FOLDER / name).read_text(encoding="utf-8"))
    return data


@lru_cache
def load_graph() -> Graph:
    return build_graph(_read("decision_graph.yaml"))


@lru_cache
def load_vague_classes() -> tuple[VagueClass, ...]:
    rows = _read("vague_terms.yaml")["classes"]
    _require_unique([r["id"] for r in rows], "vague class")
    classes = []
    for r in rows:
        if r["decision"] is not None and r["decision"] not in load_graph().decisions:
            raise KnowledgeError(f"dangling link in vague class {r['id']}")
        patterns: list[tuple[re.Pattern[str], str | None]] = [
            (keyword_pattern(term), term) for term in r["terms"]
        ]
        patterns += [(re.compile(p, re.IGNORECASE), None) for p in r.get("patterns", [])]
        classes.append(
            VagueClass(
                id=r["id"],
                category=Category(r["category"]),
                decision=r["decision"],
                follow_up=r["follow_up"],
                reason=r["reason"],
                measured=r.get("measured"),
                patterns=tuple(patterns),
            )
        )
    return tuple(classes)
