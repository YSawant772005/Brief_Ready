"""Shapes the model must return. Every field is required, as strict mode demands."""

from typing import Any, Literal

from pydantic import BaseModel

from app.schemas.enums import ConflictVerdict, ProjectType
from app.schemas.pipeline import RawClaim, StrictModel


class VagueAnswer(StrictModel):
    hit_id: str
    describes_project: bool


class ExtractOutput(StrictModel):
    project_type: ProjectType | Literal["unknown"]
    project_type_quotes: list[str]
    claims: list[RawClaim]
    vague_hits: list[VagueAnswer]


class SupportAnswer(StrictModel):
    claim_id: str
    support: Literal["supported", "partial", "unsupported"]
    reason: str


class SupportOutput(StrictModel):
    verdicts: list[SupportAnswer]


class ConflictAnswer(StrictModel):
    claim_a: str
    claim_b: str
    verdict: ConflictVerdict
    explanation: str


class ConflictOutput(StrictModel):
    pairs: list[ConflictAnswer]


def strict_schema(model: type[BaseModel]) -> dict[str, Any]:
    """JSON schema with references inlined and only strict-mode keywords kept."""
    schema = model.model_json_schema()
    definitions = schema.pop("$defs", {})

    def clean(node: Any) -> Any:
        if isinstance(node, list):
            return [clean(item) for item in node]
        if not isinstance(node, dict):
            return node
        if "$ref" in node:
            return clean(definitions[node["$ref"].rsplit("/", 1)[-1]])
        out = {k: clean(v) for k, v in node.items() if k in {"type", "items", "anyOf"}}
        for key in ("enum", "const"):
            if key in node:
                out[key] = node[key]
        if "properties" in node:
            out["properties"] = {k: clean(v) for k, v in node["properties"].items()}
            out["required"] = list(node["properties"])
            out["additionalProperties"] = False
        return out

    result: dict[str, Any] = clean(schema)
    return result
