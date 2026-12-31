import pytest

from app.knowledge.loader import load_graph
from app.llm.client import Completion
from app.pipeline.extract import _concept_list
from app.services import rag as rag_service
from tests.api.conftest import ApiLLM, make_project, raw_claim, wait_done


class _CountingRagLLM:
    def __init__(self) -> None:
        self.calls = 0

    async def complete(self, name, system, user, schema):
        self.calls += 1
        return Completion(
            data=schema.model_validate(
                {
                    "answer": "Our deposit is 50% upfront [1].",
                    "suggested_client_reply": "We take a 50% deposit before kickoff.",
                    "cited_indices": [1],
                    "confidence": "high",
                    "grounded": True,
                }
            ),
            model="openai/gpt-oss-20b",
        )


def test_kg_concept_pruning_reduces_extract_prompt_size():
    graph = load_graph()
    full_list = _concept_list(graph, None)
    pruned_design = _concept_list(graph, "We need Figma mockups and UI design for our studio.")
    pruned_site = _concept_list(graph, "Build a simple website for our local bakery.")
    assert len(pruned_design) < len(full_list)
    assert len(pruned_site) < len(full_list)
    assert "budget" in pruned_design
    assert "deadline" in pruned_design


@pytest.mark.asyncio
async def test_verbatim_support_and_orthogonal_conflict_gates_skip_llm_calls(client_app):
    fake = ApiLLM()
    fake.claims = [
        raw_claim(
            "deliverable",
            "Build a website for our studio.",
            "Build a website for our studio.",
        ),
        raw_claim(
            "budget",
            "Budget is Rs 50,000.",
            "Budget is Rs 50,000.",
            concept="budget",
            value_type="money",
            value_text="Rs 50,000",
        ),
        raw_claim(
            "timeline",
            "Launch by 20 March 2027.",
            "Launch by 20 March 2027.",
            concept="deadline",
            value_type="date",
            value_text="20 March 2027",
        ),
    ]
    async with client_app(fake) as (client, _app):
        _pid, detail = await make_project(
            client,
            "Build a website for our studio. Budget is Rs 50,000. Launch by 20 March 2027.",
        )
        # All 3 claims are verbatim & orthogonal -> ONLY 1 LLM call (0 support, 0 conflict)!
        assert fake.calls == ["extract"]
        assert detail["summary"]["confirmed"] == 3

        # Cost stats reflect the 2 skipped LLM calls and 3 auto-verified verbatim quotes
        overview = (await client.get("/api/v1/rag/documents")).json()
        assert overview["cost_stats"]["llm_calls_saved"] >= 2
        assert overview["cost_stats"]["support_auto_verified"] >= 3
        assert overview["cost_stats"]["conflict_calls_skipped"] >= 1


@pytest.mark.asyncio
async def test_reply_delta_sends_only_new_reply_text(client_app):
    seen_extract_users: list[str] = []

    class _SpyLLM(ApiLLM):
        async def complete(self, name, system, user, schema):
            if name == "extract":
                seen_extract_users.append(user)
            return await super().complete(name, system, user, schema)

    fake = _SpyLLM()
    fake.claims = [
        raw_claim(
            "deliverable",
            "Build a website for our bakery.",
            "Build a website for our bakery.",
        ),
    ]
    async with client_app(fake) as (client, _app):
        pid, _ = await make_project(client, "Build a website for our bakery.")

        # On follow-up reply, extract should receive ONLY the new reply text inside <<<REQUEST...>>>
        fake.claims = [
            raw_claim(
                "budget",
                "Budget is Rs 75,000.",
                "Budget is Rs 75,000.",
                concept="budget",
                value_type="money",
                value_text="Rs 75,000",
            ),
        ]
        res = await client.post(
            f"/api/v1/projects/{pid}/reply",
            json={"reply_text": "Budget is Rs 75,000."},
        )
        assert res.status_code == 202
        updated = await wait_done(client, pid)
        assert updated["summary"]["confirmed"] == 2
        assert len(seen_extract_users) == 2
        delta_block = seen_extract_users[1].split("<<<REQUEST\n", 1)[1].split("\nREQUEST>>>", 1)[0]
        assert delta_block.strip() == "Budget is Rs 75,000."
        assert "Build a website for our bakery." not in delta_block


@pytest.mark.asyncio
async def test_rag_fast_mode_and_answer_cache_save_llm_calls(client_app, monkeypatch):
    fake = ApiLLM()
    spy_rag = _CountingRagLLM()
    monkeypatch.setattr(rag_service, "build_llm", lambda: spy_rag)

    async with client_app(fake) as (client, _app):
        await client.post(
            "/api/v1/rag/documents",
            json={
                "title": "Deposit Policy",
                "content": "All studio projects require a 50% upfront deposit before kickoff.",
                "source_type": "note",
            },
        )

        # 1. Fast Search ($0) makes 0 LLM calls
        fast = (
            await client.post(
                "/api/v1/rag/ask",
                json={"query": "deposit upfront policy", "mode": "fast"},
            )
        ).json()
        assert fast["grounded"] is True
        assert fast["used_llm"] is False
        assert spy_rag.calls == 0

        # 2. First AI query calls Groq once and caches the result
        first = (
            await client.post(
                "/api/v1/rag/ask",
                json={"query": "What is our deposit policy?", "mode": "ai"},
            )
        ).json()
        assert first["used_llm"] is True
        assert first["cached"] is False
        assert spy_rag.calls == 1

        # 3. Repeated AI query hits cache ($0, still only 1 total LLM call!)
        second = (
            await client.post(
                "/api/v1/rag/ask",
                json={"query": "  what is our deposit policy? ", "mode": "ai"},
            )
        ).json()
        assert second["cached"] is True
        assert second["used_llm"] is False
        assert second["answer"] == first["answer"]
        assert spy_rag.calls == 1

        # 4. Adding a new document invalidates cache cleanly
        await client.post(
            "/api/v1/rag/documents",
            json={
                "title": "Timeline Guide",
                "content": "Standard web projects take 3 weeks from kickoff to launch.",
                "source_type": "note",
            },
        )
        third = (
            await client.post(
                "/api/v1/rag/ask",
                json={"query": "What is our deposit policy?", "mode": "ai"},
            )
        ).json()
        assert third["cached"] is False
        assert spy_rag.calls == 2


@pytest.mark.asyncio
async def test_same_and_similar_request_reuse_questions_at_zero_ai_then_use_ai_on_reply(
    client_app,
):
    fake = ApiLLM()
    fake.project_type = "ecommerce"
    fake.claims = [
        raw_claim(
            "deliverable",
            "An online shop for our bakery is wanted.",
            "Build an online shop for our bakery.",
        ),
    ]
    async with client_app(fake) as (client, _app):
        # 1. First client request runs Groq AI once and stores the question set
        p1_id, p1 = await make_project(client, "Build an online shop for our bakery.")
        p1_questions = [q["text"] for q in p1["questions"] if q["bucket"] == "ask_first"]
        assert p1_questions
        calls_after_p1 = len(fake.calls)
        assert calls_after_p1 >= 1

        # 2. Exact same request -> 0 AI calls ($0), returns exact same set of questions!
        p2_id, p2 = await make_project(client, "Build an online shop for our bakery.")
        assert len(fake.calls) == calls_after_p1
        assert "same_request_reused" in p2["run"]["notices"]
        p2_questions = [q["text"] for q in p2["questions"] if q["bucket"] == "ask_first"]
        assert p2_questions == p1_questions

        # 3. Similar request -> 0 AI calls ($0), same questions, NEVER copies Client 1's confirmed!
        p3_id, p3 = await make_project(client, "Build an online shop for our flower bakery.")
        assert len(fake.calls) == calls_after_p1
        assert "similar_request_reused" in p3["run"]["notices"]
        assert p3["confirmed"] == []
        p3_questions = [q["text"] for q in p3["questions"] if q["bucket"] == "ask_first"]
        assert p3_questions == p1_questions

        # 4. After Client 3 replies -> live Groq AI runs to extract their real answers!
        fake.claims = [
            raw_claim(
                "deliverable",
                "An online shop for our flower bakery.",
                "Build an online shop for our flower bakery.",
            ),
            raw_claim(
                "budget",
                "Budget is Rs 60,000.",
                "Budget is Rs 60,000.",
                concept="budget",
                value_type="money",
                value_text="Rs 60,000",
            ),
        ]
        reply_res = await client.post(
            f"/api/v1/projects/{p3_id}/reply",
            json={"reply_text": "Budget is Rs 60,000."},
        )
        assert reply_res.status_code == 202
        p3_after = await wait_done(client, p3_id)
        assert len(fake.calls) > calls_after_p1
        assert p3_after["summary"]["confirmed"] == 2
        assert p1_id != p2_id != p3_id
