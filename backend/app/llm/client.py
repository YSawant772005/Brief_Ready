"""Groq free-plan client: one model per step, a fallback model, and a one-at-a-time queue.

Nothing here logs request text, quotes, prompts or model output.
"""

import asyncio
import time
import weakref
from dataclasses import dataclass, field
from typing import Any, Generic, Protocol, TypeVar

import openai
import structlog
from pydantic import BaseModel, ValidationError

from app.config import Settings, get_settings
from app.llm.schemas import strict_schema

log = structlog.get_logger()

GROQ_URL = "https://api.groq.com/openai/v1"
MAX_RETRY_AFTER = 45.0
SEED = 7

Output = TypeVar("Output", bound=BaseModel)


class LLMError(Exception):
    pass


class NoModelConfigured(LLMError):
    pass


class ModelUnavailable(LLMError):
    def __init__(self, message: str, *, reason: str = "unavailable") -> None:
        super().__init__(message)
        self.reason = reason


@dataclass(frozen=True)
class Completion(Generic[Output]):
    data: Output
    model: str
    host: str = "groq"
    prompt_tokens: int = 0
    completion_tokens: int = 0
    duration_ms: float = 0.0


class StructuredModel(Protocol):
    async def complete(
        self, name: str, system: str, user: str, schema: type[Output]
    ) -> Completion[Output]: ...


@dataclass(frozen=True)
class Target:
    model: str
    reasoning_effort: str
    max_tokens: int


@dataclass
class LLMClient:
    client: Any
    targets: dict[str, list[Target]]
    timeout_seconds: float = 45
    _semaphores: weakref.WeakKeyDictionary[asyncio.AbstractEventLoop, asyncio.Semaphore] = field(
        default_factory=weakref.WeakKeyDictionary, init=False
    )

    def _semaphore(self) -> asyncio.Semaphore:
        loop = asyncio.get_running_loop()
        sem = self._semaphores.get(loop)
        if sem is None:
            sem = self._semaphores[loop] = asyncio.Semaphore(1)
        return sem

    async def complete(
        self, name: str, system: str, user: str, schema: type[Output]
    ) -> Completion[Output]:
        async with self._semaphore():
            return await self._complete_locked(name, system, user, schema)

    async def _complete_locked(
        self, name: str, system: str, user: str, schema: type[Output]
    ) -> Completion[Output]:
        targets = self.targets.get(name, [])
        if not targets:
            raise ModelUnavailable(f"no model configured for {name}")
        response_format = {
            "type": "json_schema",
            "json_schema": {"name": name, "strict": True, "schema": strict_schema(schema)},
        }
        last_reason = "unavailable"
        for index, target in enumerate(targets):
            messages: list[dict[str, str]] = [
                {"role": "system", "content": system},
                {"role": "user", "content": user},
            ]
            is_last = index == len(targets) - 1
            budget = 2
            used = 0
            while used < budget:
                started = time.perf_counter()
                used += 1
                outcome = "ok"
                wait_seconds = 0.0
                try:
                    response = await self.client.chat.completions.create(
                        model=target.model,
                        messages=messages,
                        temperature=0,
                        seed=SEED,
                        max_completion_tokens=target.max_tokens,
                        response_format=response_format,
                        extra_body={"reasoning_effort": target.reasoning_effort},
                    )
                    content = response.choices[0].message.content if response.choices else None
                    data = schema.model_validate_json(content or "")
                except ValidationError as error:
                    outcome = "invalid_structure"
                    messages = [
                        *messages[:2],
                        {
                            "role": "user",
                            "content": (
                                "Your last answer did not match the required JSON schema "
                                f"({error.error_count()} problem(s)). Answer with JSON only."
                            ),
                        },
                    ]
                except openai.RateLimitError as error:
                    outcome = "rate_limited"
                    last_reason = "rate_limited"
                    wait_seconds = _retry_after(error, used)
                except (
                    openai.APITimeoutError,
                    openai.APIConnectionError,
                    openai.InternalServerError,
                ) as error:
                    outcome = type(error).__name__
                    last_reason = "unavailable"
                except openai.BadRequestError as error:
                    text = str(error).lower()
                    if "rate_limit" in text or "tokens" in text:
                        outcome = "rate_limited"
                        last_reason = "rate_limited"
                        wait_seconds = _retry_after(error, used)
                    else:
                        outcome = "bad_request"
                        last_reason = "unavailable"
                except openai.OpenAIError:
                    outcome = "openai_error"
                    last_reason = "unavailable"
                else:
                    duration = round((time.perf_counter() - started) * 1000, 1)
                    self._log(name, target, used, "ok", duration)
                    usage = response.usage
                    return Completion(
                        data=data,
                        model=target.model,
                        host="groq",
                        prompt_tokens=usage.prompt_tokens if usage else 0,
                        completion_tokens=usage.completion_tokens if usage else 0,
                        duration_ms=duration,
                    )
                self._log(
                    name, target, used, outcome, round((time.perf_counter() - started) * 1000, 1)
                )
                if outcome == "rate_limited":
                    if not is_last:
                        break  # The fallback model has its own allowance; switch straight away.
                    if used < budget:
                        await asyncio.sleep(min(wait_seconds, 45.0))
                elif used < budget:
                    await asyncio.sleep(1.0)
        reason = "rate_limited" if last_reason == "rate_limited" else "unavailable"
        raise ModelUnavailable(f"model calls failed for {name}", reason=reason)

    def _log(self, name: str, target: Target, attempt: int, outcome: str, duration: float) -> None:
        log.info(
            "model_call",
            call=name,
            model=target.model,
            attempt=attempt,
            outcome=outcome,
            duration_ms=duration,
        )


def _retry_after(error: openai.APIStatusError, attempt: int) -> float:
    value = error.response.headers.get("retry-after", "")
    try:
        seconds = float(value)
    except ValueError:
        seconds = 5.0 * attempt
    return min(max(seconds, 1.0), MAX_RETRY_AFTER)


def _effort(model: str) -> str:
    return "none" if model.lower().startswith("qwen/") else "low"


def configured_targets(settings: Settings) -> dict[str, list[Target]]:
    rows = {
        "extract": (
            (settings.extract_model, 3000),
            (settings.extract_fallback_model, 3000),
        ),
        "support": (
            (settings.support_model, 2000),
            (settings.support_fallback_model, 2000),
        ),
        "conflict": (
            (settings.conflict_model, 2000),
            (settings.conflict_fallback_model, 2000),
        ),
        "rag": (
            (settings.rag_model, 900),
            (settings.rag_fallback_model, 900),
        ),
    }
    targets: dict[str, list[Target]] = {}
    for step, entries in rows.items():
        seen: set[str] = set()
        targets[step] = []
        for model, max_tokens in entries:
            if model and model not in seen:
                seen.add(model)
                targets[step].append(Target(model, _effort(model), max_tokens))
    return targets


def build_llm(settings: Settings | None = None) -> LLMClient:
    settings = settings or get_settings()
    key = settings.groq_api_key
    if key is None or not key.get_secret_value().strip():
        raise NoModelConfigured("GROQ_API_KEY is not set")
    client = openai.AsyncOpenAI(
        api_key=key.get_secret_value().strip(),
        base_url=GROQ_URL,
        timeout=settings.model_timeout_seconds,
        max_retries=0,
    )
    return LLMClient(
        client=client,
        targets=configured_targets(settings),
        timeout_seconds=settings.model_timeout_seconds,
    )
