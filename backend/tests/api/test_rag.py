import pytest

from app.llm.client import Completion
from app.services import rag as rag_service
from tests.api.conftest import ApiLLM, make_project, raw_claim


class _FakeRagLLM:
    async def complete(self, name, system, user, schema):
        assert name == "rag"
        return Completion(
            data=schema.model_validate(
                {
                    "answer": "Our standard policy is a 50% upfront deposit before kickoff [1].",
                    "suggested_client_reply": (
                        "Just to confirm, we require a 50% deposit before kickoff — works for you?"
                    ),
                    "cited_indices": [1],
                    "confidence": "high",
                    "grounded": True,
                }
            ),
            model="fake-groq-rag",
        )


@pytest.mark.asyncio
async def test_rag_ingest_auto_index_retrieve_and_grounded_answer(client_app, monkeypatch):
    fake = ApiLLM()
    fake.claims = [
        raw_claim(
            "deliverable",
            "An online bakery shop is wanted.",
            "Build an online shop for our bakery with UPI payments.",
        ),
    ]
    async with client_app(fake) as (client, _app):
        # 1. Index a studio policy document
        create_res = await client.post(
            "/api/v1/rag/documents",
            json={
                "title": "Studio Pricing & Payment Policy",
                "content": (
                    "We require a 50% deposit upfront before design kickoff and the remaining "
                    "50% before launch. Standard delivery time for an online shop is 3 weeks. "
                    "UPI and card gateways are supported."
                ),
                "source_type": "note",
            },
        )
        assert create_res.status_code == 201, create_res.text
        doc = create_res.json()
        assert doc["chunk_count"] >= 1
        assert doc["source_type"] == "note"

        # 2. Create a project -> auto-indexed into RAG!
        project_id, _ = await make_project(
            client, "Build an online shop for our bakery with UPI payments."
        )

        overview = (await client.get("/api/v1/rag/documents")).json()
        assert overview["total_documents"] == 2
        assert overview["total_chunks"] >= 2
        assert any(d["project_id"] == project_id for d in overview["documents"])

        # 3. Project RAG context retrieves matching studio doc (and excludes self)
        ctx = (await client.get(f"/api/v1/projects/{project_id}/rag-context")).json()
        assert len(ctx) >= 1
        assert ctx[0]["document_id"] == doc["id"]
        assert all(c["project_id"] != project_id for c in ctx)

        # 4. Ask RAG with mocked Groq LLM -> grounded answer + citations + suggested client reply
        monkeypatch.setattr(rag_service, "build_llm", lambda: _FakeRagLLM())
        ask_res = await client.post(
            "/api/v1/rag/ask",
            json={"query": "What is our deposit policy?", "project_id": project_id},
        )
        assert ask_res.status_code == 200, ask_res.text
        ans = ask_res.json()
        assert ans["grounded"] is True
        assert ans["used_llm"] is True
        assert ans["model"] == "fake-groq-rag"
        assert "50%" in ans["answer"]
        assert ans["suggested_client_reply"] is not None
        assert len(ans["citations"]) == 1
        assert ans["citations"][0]["document_title"] == "Studio Pricing & Payment Policy"

        # 5. Delete studio doc cleanly
        del_doc = await client.delete(f"/api/v1/rag/documents/{doc['id']}")
        assert del_doc.status_code == 204


@pytest.mark.asyncio
async def test_rag_extractive_fallback_and_unmatched_query(client_app):
    fake = ApiLLM()
    async with client_app(fake) as (client, _app):
        # Empty KB returns honest ungrounded answer
        empty = (
            await client.post("/api/v1/rag/ask", json={"query": "What is our refund policy?"})
        ).json()
        assert empty["grounded"] is False
        assert empty["citations"] == []

        # With a document and no GROQ_API_KEY configured, falls back cleanly to extractive RAG
        await client.post(
            "/api/v1/rag/documents",
            json={
                "title": "Refund Policy",
                "content": "Deposits are non-refundable once initial wireframes are delivered.",
                "source_type": "upload",
            },
        )
        fallback = (
            await client.post("/api/v1/rag/ask", json={"query": "refund policy for deposits"})
        ).json()
        assert fallback["grounded"] is True
        assert fallback["used_llm"] is False
        assert "Refund Policy" in fallback["answer"]
        assert len(fallback["citations"]) == 1

        # Deleting workspace cascades RAG tables cleanly
        del_ws = await client.delete("/api/v1/workspace")
        assert del_ws.status_code == 204
