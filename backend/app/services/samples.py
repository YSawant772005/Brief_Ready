"""Stored engine results for the built-in samples, to spare the free model allowance."""

import hashlib
import json
from functools import lru_cache
from pathlib import Path

from pydantic import ValidationError
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import Settings
from app.models import SampleResult, utcnow
from app.schemas.enums import RunState
from app.schemas.pipeline import AnalysisResult, StrictModel

_APP = Path(__file__).resolve().parents[1]
REUSED_NOTICE = "sample_result_reused"


class Sample(StrictModel):
    id: str
    label: str
    text: str


@lru_cache
def samples() -> tuple[Sample, ...]:
    raw = json.loads((_APP / "services" / "samples.json").read_text(encoding="utf-8"))
    return tuple(Sample.model_validate(entry) for entry in raw)


def match(text: str) -> Sample | None:
    return next((sample for sample in samples() if sample.text == text), None)


@lru_cache
def engine_fingerprint() -> str:
    """Hashes the prompts, decision graph and rules, so any change to them drops the cache."""
    digest = hashlib.sha256()
    for folder in ("pipeline", "llm", "knowledge", "schemas"):
        for path in sorted((_APP / folder).rglob("*")):
            if path.suffix in {".py", ".md", ".yaml", ".yml", ".json"}:
                digest.update(path.relative_to(_APP).as_posix().encode())
                digest.update(path.read_bytes().replace(b"\r\n", b"\n"))
    return digest.hexdigest()


def cache_key(settings: Settings) -> str:
    models = [
        settings.extract_model,
        settings.extract_fallback_model,
        settings.support_model,
        settings.support_fallback_model,
        settings.conflict_model,
        settings.conflict_fallback_model,
    ]
    return hashlib.sha256("|".join([*models, engine_fingerprint()]).encode()).hexdigest()


async def load(session: AsyncSession, settings: Settings, sample: Sample) -> AnalysisResult | None:
    row = await session.get(SampleResult, sample.id)
    if row is None or row.cache_key != cache_key(settings):
        return None
    try:
        result = AnalysisResult.model_validate_json(json.dumps(row.result))
    except ValidationError:
        return None
    result.notices = [*result.notices, REUSED_NOTICE]
    return result


async def store(
    session: AsyncSession, settings: Settings, sample: Sample, result: AnalysisResult
) -> None:
    # A "done" run that had to skip a check is not full enough to serve to everyone.
    if result.state != RunState.DONE or any("unavailable" in n for n in result.notices):
        return
    await session.merge(
        SampleResult(
            sample_id=sample.id,
            cache_key=cache_key(settings),
            result=result.model_dump(mode="json"),
            created_at=utcnow(),
        )
    )
