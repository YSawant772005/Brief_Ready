from collections.abc import Iterable
from dataclasses import dataclass

from app.schemas.enums import Category, ProjectType

FALLBACK_TYPE_DECISION = "project_kind"


@dataclass(frozen=True)
class Decision:
    id: str
    label: str
    category: Category
    importance: int
    unlocks: tuple[str, ...]
    question: str
    why: str
    keywords: tuple[str, ...]


@dataclass(frozen=True)
class Concept:
    id: str
    label: str
    triggers: tuple[str, ...]
    settles: str | None


@dataclass(frozen=True)
class TypeNode:
    id: ProjectType
    label: str
    parent: ProjectType | None
    asks: tuple[str, ...]
    keywords: tuple[str, ...]


@dataclass(frozen=True)
class Activation:
    paths: dict[str, list[str]]
    triggered_by: dict[str, str]


@dataclass(frozen=True)
class Graph:
    version: str
    types: dict[ProjectType, TypeNode]
    type_keyword_order: tuple[ProjectType, ...]
    decisions: dict[str, Decision]
    concepts: dict[str, Concept]
    incompatible: frozenset[frozenset[str]]

    def type_decisions(self, project_type: ProjectType) -> list[str]:
        node = self.types[project_type]
        inherited = self.type_decisions(node.parent) if node.parent else []
        own = [d for d in node.asks if d not in inherited]
        combined = [d for d in inherited + own if d != FALLBACK_TYPE_DECISION]
        return (
            combined + [FALLBACK_TYPE_DECISION] if project_type is ProjectType.PROJECT else combined
        )

    def activate(self, project_type: ProjectType, concepts: Iterable[str]) -> Activation:
        type_label = self.types[project_type].label
        paths = {
            d: [type_label, self.decisions[d].label] for d in self.type_decisions(project_type)
        }
        triggered_by: dict[str, str] = {}
        for concept_id in sorted(set(concepts)):
            concept = self.concepts.get(concept_id)
            if concept is None:
                continue
            for decision_id in concept.triggers:
                triggered_by.setdefault(decision_id, concept_id)
                label = concept.label[0].upper() + concept.label[1:]
                paths.setdefault(decision_id, [label, self.decisions[decision_id].label])
        return Activation(paths=paths, triggered_by=triggered_by)

    def decision_of(self, concept_id: str | None) -> str | None:
        if concept_id is None:
            return None
        if concept_id in self.decisions:
            return concept_id
        concept = self.concepts.get(concept_id)
        return concept.settles if concept else None

    def known_id(self, concept_id: str | None) -> str | None:
        known = concept_id in self.concepts or concept_id in self.decisions
        return concept_id if known else None

    def waiting(self, decision_id: str, open_ids: set[str]) -> int:
        """Open decisions further along UNLOCKS. A closed decision stops the walk."""
        seen: set[str] = set()
        stack = [decision_id]
        while stack:
            for nxt in self.decisions[stack.pop()].unlocks:
                if nxt in open_ids and nxt not in seen:
                    seen.add(nxt)
                    stack.append(nxt)
        return len(seen)
