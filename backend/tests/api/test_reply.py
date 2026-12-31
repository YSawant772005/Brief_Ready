import pytest

from tests.api.conftest import ApiLLM, make_project, raw_claim, wait_done


@pytest.mark.asyncio
async def test_client_reply_appends_text_reanalyses_and_updates_questions(client_app):
    fake = ApiLLM()
    fake.claims = [
        raw_claim("deliverable", "A website is wanted.", "Build a website for our studio."),
    ]
    async with client_app(fake) as (client, _app):
        project_id, first = await make_project(client, "Build a website for our studio.")
        first_missing = {m["statement"] for m in first["missing"]}
        assert "Deadline" in first_missing
        assert "Budget" in first_missing

        # Client replies with deadline and budget.
        fake.claims = [
            raw_claim("deliverable", "A website is wanted.", "Build a website for our studio."),
            raw_claim(
                "timeline",
                "Launch by 20 March 2027.",
                "Launch by 20 March 2027.",
                concept="deadline",
                value_type="date",
                value_text="20 March 2027",
            ),
            raw_claim(
                "budget",
                "Budget is Rs 50,000.",
                "Budget is Rs 50,000.",
                concept="budget",
                value_type="money",
                value_text="Rs 50,000",
            ),
        ]
        reply_res = await client.post(
            f"/api/v1/projects/{project_id}/reply",
            json={"reply_text": "Launch by 20 March 2027. Budget is Rs 50,000."},
        )
        assert reply_res.status_code == 202, reply_res.text

        updated = await wait_done(client, project_id)
        assert "--- Client reply ---" in updated["request_text"]
        assert "Launch by 20 March 2027." in updated["request_text"]
        assert updated["summary"]["confirmed"] == 3
        updated_missing = {m["statement"] for m in updated["missing"]}
        assert "Deadline" not in updated_missing
        assert "Budget" not in updated_missing


@pytest.mark.asyncio
async def test_client_reply_validation_rejects_blank_or_oversized(client_app):
    fake = ApiLLM()
    async with client_app(fake, max_request_chars=120) as (client, _app):
        project_id, _ = await make_project(client, "Build a website for our studio.")

        short = await client.post(f"/api/v1/projects/{project_id}/reply", json={"reply_text": "  "})
        assert short.status_code == 422
        assert short.json()["error"]["code"] == "REPLY_TOO_SHORT"

        long_reply = "a" * 120
        too_long = await client.post(
            f"/api/v1/projects/{project_id}/reply", json={"reply_text": long_reply}
        )
        assert too_long.status_code == 422
        assert too_long.json()["error"]["code"] == "REQUEST_TOO_LONG"


@pytest.mark.asyncio
async def test_client_reply_can_settle_earlier_statement_as_change_of_mind(client_app):
    fake = ApiLLM()
    fake.claims = [
        raw_claim(
            "deliverable",
            "The site has 5 pages.",
            "5 pages",
            concept="page_list",
            value_type="count",
            value_text="5",
        ),
    ]
    async with client_app(fake) as (client, _app):
        project_id, _ = await make_project(client, "Build a website with 5 pages.")

        # Follow-up reply changes page count without needing the word "Actually".
        fake.claims = [
            raw_claim(
                "deliverable",
                "The site has 5 pages.",
                "5 pages",
                concept="page_list",
                value_type="count",
                value_text="5",
            ),
            raw_claim(
                "deliverable",
                "The site has 3 pages.",
                "Let us do 3 pages.",
                concept="page_list",
                value_type="count",
                value_text="3",
            ),
        ]
        fake.pairs = [("c1", "c2", "change_of_mind")]
        res = await client.post(
            f"/api/v1/projects/{project_id}/reply",
            json={"reply_text": "Let us do 3 pages."},
        )
        assert res.status_code == 202
        updated = await wait_done(client, project_id)
        assert updated["conflicts"] == []
        assert any(
            item["statement"] == "The site has 3 pages." and item["replaces_text"] == "5 pages"
            for item in updated["confirmed"]
        )


@pytest.mark.asyncio
async def test_reply_resolves_earlier_vague_word_and_prioritizes_reply_questions(client_app):
    fake = ApiLLM()
    fake.claims = [
        raw_claim("deliverable", "A website is wanted.", "Build a website quickly."),
    ]
    async with client_app(fake) as (client, _app):
        project_id, first = await make_project(client, "Build a website quickly.")
        assert any("quickly" in u["statement"] for u in first["unclear"])

        # Client replies with an exact date (resolving "quickly") AND introduces tentative booking.
        fake.claims = [
            raw_claim("deliverable", "A website is wanted.", "Build a website quickly."),
            raw_claim(
                "timeline",
                "Launch by 20 March 2027.",
                "Launch by 20 March 2027.",
                concept="deadline",
                value_type="date",
                value_text="20 March 2027",
            ),
            raw_claim(
                "feature",
                "Online booking may be added later.",
                "Maybe add online booking later.",
                modality="tentative",
                concept="booking",
            ),
        ]
        res = await client.post(
            f"/api/v1/projects/{project_id}/reply",
            json={"reply_text": "Launch by 20 March 2027. Maybe add online booking later."},
        )
        assert res.status_code == 202
        updated = await wait_done(client, project_id)

        # Earlier vague "quickly" is resolved by the confirmed deadline in the reply!
        assert not any("quickly" in u["statement"] for u in updated["unclear"])
        assert any(
            c["statement"] == "Launch by 20 March 2027." and "quickly" in (c["replaces_text"] or "")
            for c in updated["confirmed"]
        )
        # Follow-up question directly addresses what the client wrote in their reply!
        reply_qs = [
            q
            for q in updated["questions"]
            if q["reason"].startswith("From the client's latest reply:")
        ]
        assert reply_qs
        assert "In your reply you mentioned" in reply_qs[0]["text"]
        assert reply_qs[0]["bucket"] == "ask_first"
