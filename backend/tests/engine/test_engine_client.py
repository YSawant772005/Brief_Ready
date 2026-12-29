from types import SimpleNamespace

import httpx
import openai
import pytest
from pydantic import SecretStr

from app.config import Settings
from app.llm.client import (
    GROQ_URL,
    LLMClient,
    ModelUnavailable,
    NoModelConfigured,
    Target,
    build_llm,
)
from app.llm.schemas import ConflictOutput, ExtractOutput, SupportOutput, strict_schema

GOOD = '{"verdicts": []}'
REQUEST = httpx.Request("POST", GROQ_URL)
TIMEOUT = openai.APITimeoutError(request=REQUEST)


def rate_limit(retry_after: str = "1") -> openai.RateLimitError:
    response = httpx.Response(429, request=REQUEST, headers={"retry-after": retry_after})
    return openai.RateLimitError("rate limited", response=response, body=None)


class Script:
    def __init__(self, *answers):
        self.answers = list(answers)
        self.models: list[str] = []
        self.chat = SimpleNamespace(completions=self)

    async def create(self, *, model, **_):
        self.models.append(model)
        answer = self.answers.pop(0)
        if isinstance(answer, Exception):
            raise answer
        message = SimpleNamespace(content=answer)
        return SimpleNamespace(choices=[SimpleNamespace(message=message)], usage=None)


def client(*answers, fallback_answers=()):
    script = Script(*answers, *fallback_answers)
    targets = {
        "support": [
            Target("qwen/primary", "none", 2000),
            Target("openai/fallback", "low", 2000),
        ]
    }
    return LLMClient(script, targets), script


async def test_one_retry_then_fallback():
    c, script = client(TIMEOUT, TIMEOUT, GOOD)
    result = await c.complete("support", "s", "u", SupportOutput)
    assert script.models == ["qwen/primary", "qwen/primary", "openai/fallback"]
    assert (result.model, result.host) == ("openai/fallback", "groq")


async def test_retry_succeeds_on_same_model():
    c, script = client(TIMEOUT, GOOD)
    result = await c.complete("support", "s", "u", SupportOutput)
    assert result.model == "qwen/primary"
    assert len(script.models) == 2


async def test_both_models_fail():
    c, _ = client(TIMEOUT, TIMEOUT, "{}", "{}")
    with pytest.raises(ModelUnavailable):
        await c.complete("support", "s", "u", SupportOutput)


async def test_rate_limit_switches_model_immediately(monkeypatch):
    async def no_sleep(_):
        return None

    monkeypatch.setattr("asyncio.sleep", no_sleep)
    c, script = client(rate_limit(), GOOD)
    result = await c.complete("support", "s", "u", SupportOutput)
    assert script.models == ["qwen/primary", "openai/fallback"]
    assert result.model == "openai/fallback"


async def test_daily_limit_exhausted_reports_rate_limited(monkeypatch):
    async def no_sleep(_):
        return None

    monkeypatch.setattr("asyncio.sleep", no_sleep)
    c, _ = client(rate_limit(), rate_limit(), rate_limit(), rate_limit(), rate_limit())
    with pytest.raises(ModelUnavailable) as info:
        await c.complete("support", "s", "u", SupportOutput)
    assert info.value.reason == "rate_limited"


def test_groq_only_key_required():
    with pytest.raises(NoModelConfigured):
        build_llm(Settings(groq_api_key=None))
    s = Settings(groq_api_key=SecretStr("gsk_test"))
    llm = build_llm(s)
    assert llm.client.base_url == GROQ_URL + "/"
    assert llm.client.max_retries == 0


def test_schema_is_strict():
    def walk(node):
        if isinstance(node, list):
            for item in node:
                walk(item)
        elif isinstance(node, dict):
            assert not {"$ref", "default", "minLength", "title"} & set(node)
            if "properties" in node:
                assert node["additionalProperties"] is False
                assert node["required"] == list(node["properties"])
                for child in node["properties"].values():
                    walk(child)
            for key in ("items", "anyOf"):
                if key in node:
                    walk(node[key])

    for model in (ExtractOutput, SupportOutput, ConflictOutput):
        walk(strict_schema(model))


def test_prompts_fit_in_free_token_budget():
    from app.knowledge.loader import load_graph
    from app.llm.prompts import load_prompt

    graph = load_graph()
    concept_list = "\n".join(f"- {c.id}: {c.label}" for c in graph.concepts.values())
    prompt_chars = len(load_prompt("extract").replace("{concepts}", concept_list))
    # 6,000 characters of request plus a ~3,000 token answer must stay under 8,000 tokens a minute.
    estimate = prompt_chars / 3.5 + 6000 / 3.2 + 3000
    assert estimate < 7800, estimate
