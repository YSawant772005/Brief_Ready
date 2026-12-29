import asyncio
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

import httpx
import pytest
from pydantic import SecretStr

from app.config import Settings
from app.llm.client import Completion, ModelUnavailable
from app.llm.schemas import (
    ConflictAnswer,
    ConflictOutput,
    ExtractOutput,
    SupportAnswer,
    SupportOutput,
)
from app.main import create_app
from app.pipeline import runner
from app.schemas.enums import Modality
from app.schemas.pipeline import RawClaim

ACTIVE = {"queued", "extracting", "verifying", "discovering"}


class ApiLLM:
    """Scriptable stand-in for Groq. Records calls so tests can check caching and limits."""

    def __init__(self) -> None:
        self.claims: list[RawClaim] | None = None
        self.project_type = "website"
        self.pairs: list[tuple[str, str, str]] = []
        self.fail_extract: str | None = None
        self.fail_support = False
        self.calls: list[str] = []

    async def complete(self, name, system, user, schema):
        self.calls.append(name)
        if name == "extract":
            if self.fail_extract:
                raise ModelUnavailable("simulated failure", reason=self.fail_extract)
            text = user.split("<<<REQUEST\n", 1)[1].split("\nREQUEST>>>", 1)[0]
            claims = self.claims
            if claims is None:
                quote = text.strip()[:60].strip()
                claims = [
                    RawClaim(
                        category="deliverable",
                        statement=quote,
                        quotes=[quote],
                        modality=Modality.FIRM,
                        concept_id=None,
                        value_type=None,
                        value_text=None,
                    )
                ]
            data = ExtractOutput(
                project_type=self.project_type,
                project_type_quotes=[],
                claims=claims,
                vague_hits=[],
            )
        elif name == "support":
            import json

            payload = json.loads(user)
            data = SupportOutput(
                verdicts=[
                    SupportAnswer(
                        claim_id=c["claim_id"],
                        support="supported" if not self.fail_support else "unsupported",
                        reason="",
                    )
                    for c in payload["pairs"]
                ]
            )
        else:
            data = ConflictOutput(
                pairs=[
                    ConflictAnswer(claim_a=a, claim_b=b, verdict=v, explanation="Needs an answer.")
                    for a, b, v in self.pairs
                ]
            )
        return Completion(data=data, model="fake/groq-test", host="groq")


@pytest.fixture
def fake_llm() -> ApiLLM:
    return ApiLLM()


@pytest.fixture
def client_app(tmp_path: Path, monkeypatch):
    """Usage: async with client_app(fake, **overrides) as (client, app): ..."""

    @asynccontextmanager
    async def open_app(
        fake: ApiLLM, **overrides: Any
    ) -> AsyncIterator[tuple[httpx.AsyncClient, Any]]:
        db_name = f"db_{open_app.counter}.sqlite"
        open_app.counter += 1
        settings = Settings(
            database_url=f"sqlite+aiosqlite:///{(tmp_path / db_name).as_posix()}",
            cookie_secret=SecretStr("test-secret-value-at-least-32-chars"),
            **overrides,
        )
        monkeypatch.setattr(runner, "build_llm", lambda: fake)
        app = create_app(settings)
        async with app.router.lifespan_context(app):
            async with httpx.AsyncClient(
                transport=httpx.ASGITransport(app=app), base_url="http://testserver"
            ) as client:
                yield client, app

    open_app.counter = 0
    return open_app


def new_visitor(app, cookie: str | None = None) -> httpx.AsyncClient:
    headers = {"Cookie": cookie} if cookie else {}
    return httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://testserver", headers=headers
    )


async def wait_done(client: httpx.AsyncClient, project_id: str, timeout: float = 10.0) -> dict:
    deadline = asyncio.get_running_loop().time() + timeout
    detail: dict = {}
    while asyncio.get_running_loop().time() < deadline:
        response = await client.get(f"/api/v1/projects/{project_id}")
        assert response.status_code == 200, response.text
        detail = response.json()
        if detail["run"]["state"] not in ACTIVE:
            return detail
        await asyncio.sleep(0.05)
    raise AssertionError(f"run {project_id} did not finish (last state {detail['run']['state']})")


async def make_project(client: httpx.AsyncClient, text: str) -> tuple[str, dict]:
    response = await client.post("/api/v1/projects", json={"request_text": text})
    assert response.status_code == 202, response.text
    project_id = response.json()["project_id"]
    return project_id, await wait_done(client, project_id)


def raw_claim(
    category: str,
    statement: str,
    quote: str,
    *,
    modality: str = "firm",
    concept: str | None = None,
    value_type: str | None = None,
    value_text: str | None = None,
) -> RawClaim:
    return RawClaim(
        category=category,
        statement=statement,
        quotes=[quote],
        modality=modality,
        concept_id=concept,
        value_type=value_type,
        value_text=value_text,
    )
