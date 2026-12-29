from pydantic import SecretStr

from app.services.samples import samples as builtin_samples

from .conftest import ApiLLM, make_project, new_visitor, raw_claim, wait_done

TEXT = "Please build a 5 page website for our bakery. Budget is 50,000 rupees."


async def test_minimum_input_flow_and_exports(client_app):
    fake = ApiLLM()
    async with client_app(fake) as (client, _):
        pid, detail = await make_project(client, TEXT)
        assert detail["run"]["state"] == "done"
        assert detail["title"]
        assert detail["received_on"] is None
        assert detail["summary"]["confirmed"] >= 1
        assert detail["confirmed"]
        for item in detail["confirmed"]:
            assert item["evidence"], item
            for e in item["evidence"]:
                assert TEXT[e["start"] : e["end"]] == e["quote"]
        assert detail["missing"]
        assert all("evidence" not in m for m in detail["missing"])
        assert detail["project_type"]["id"] == "website"
        assert all(c["provenance"] != "decision_graph" for c in detail["confirmed"])
        assert len([q for q in detail["questions"] if q["bucket"] == "ask_first"]) <= 5

        brief = (await client.get(f"/api/v1/projects/{pid}/export?part=brief&format=text")).json()[
            "content"
        ]
        for heading in (
            "Project overview:",
            "Objectives:",
            "Deliverables:",
            "Functional scope:",
            "Timeline:",
            "Budget:",
            "Acceptance criteria:",
        ):
            assert heading in brief, heading
        assert "Unresolved decisions:" in brief
        assert "Questions for the client:" in brief

        unresolved = brief.split("Unresolved decisions:")[1].split("Questions for the client:")[0]
        for item in detail["unclear"]:
            assert item["statement"][:25] in unresolved, item["statement"]
        for m in detail["missing"]:
            present = m["statement"][:20] in unresolved
            assert present == (m["importance"] >= 3), m
        # Every open line in Unresolved decisions is marked.
        for line in unresolved.splitlines():
            if line.startswith("- "):
                assert "To be confirmed:" in line

        checklist = (
            await client.get(f"/api/v1/projects/{pid}/export?part=checklist&format=text")
        ).json()["content"]
        assert "Waiting for the client:" in checklist
        to_do = checklist.split("To do:")[1].split("Waiting for the client:")[0]
        for item in detail["unclear"]:
            assert item["statement"][:25] not in to_do

        questions = (
            await client.get(f"/api/v1/projects/{pid}/export?part=questions&format=text")
        ).json()["content"]
        assert questions.startswith("Hello,")


async def test_confirm_add_and_reopen_without_notes(client_app):
    fake = ApiLLM()
    async with client_app(fake) as (client, _):
        pid, detail = await make_project(client, "The site must be fast. Make it modern.")
        open_item = next(i for i in detail["unclear"] if i["reason_code"] == "vague_term")

        r = await client.post(
            f"/api/v1/items/{open_item['id']}/confirm",
            json={"version": open_item["version"], "answer": "A clean, minimal layout"},
        )
        assert r.status_code == 200, r.text
        detail = r.json()
        confirmed = next(i for i in detail["confirmed"] if i["id"] == open_item["id"])
        assert confirmed["provenance"] == "user_confirmed"
        assert confirmed["confirmation_note"] is None
        assert confirmed["can_reopen"] is True

        other = next(i for i in detail["unclear"] if i["id"] != open_item["id"])
        r = await client.post(
            f"/api/v1/items/{other['id']}/confirm",
            json={
                "version": other["version"],
                "answer": "By Friday 15 January 2027",
                "note": "   ",
            },
        )
        assert r.status_code == 200
        detail = r.json()
        c2 = next(i for i in detail["confirmed"] if i["id"] == other["id"])
        assert c2["confirmation_note"] is None

        r = await client.post(
            f"/api/v1/projects/{pid}/items",
            json={"category": "quality", "text": "Pages load in under 2 seconds"},
        )
        assert r.status_code == 201, r.text
        detail = r.json()
        added = next(i for i in detail["confirmed"] if i["provenance"] == "user_added")
        assert added["category"] == "quality"
        checklist = (
            await client.get(f"/api/v1/projects/{pid}/export?part=checklist&format=text")
        ).json()["content"]
        to_do = checklist.split("To do:")[1].split("Waiting for the client:")[0]
        assert "Pages load in under 2 seconds" in to_do
        brief = (await client.get(f"/api/v1/projects/{pid}/export?part=brief&format=text")).json()[
            "content"
        ]
        assert "Non-functional requirements:" in brief
        assert "Confirmed by you" in brief and "Added by you" in brief

        r = await client.post(
            f"/api/v1/items/{open_item['id']}/reopen", json={"version": confirmed["version"]}
        )
        assert r.status_code == 200, r.text
        detail = r.json()
        assert open_item["id"] in [u["id"] for u in detail["unclear"]]
        assert open_item["id"] not in [c["id"] for c in detail["confirmed"]]


async def test_edits_preserve_status_and_survive_rediscovery(client_app):
    fake = ApiLLM()
    async with client_app(fake) as (client, _):
        _, detail = await make_project(client, "The design must be modern. We need a logo by May.")
        target = detail["unclear"][0]
        r = await client.patch(
            f"/api/v1/items/{target['id']}",
            json={"version": target["version"], "user_text": "Reworded open point"},
        )
        assert r.status_code == 200
        detail = r.json()
        still_open = next(i for i in detail["unclear"] if i["id"] == target["id"])
        assert still_open["user_text"] == "Reworded open point"

        r = await client.patch(
            f"/api/v1/items/{target['id']}",
            json={"version": target["version"], "user_text": "Stale write"},
        )
        assert r.status_code == 409
        assert r.json()["error"]["code"] == "VERSION_CONFLICT"

        low = min(detail["missing"], key=lambda m: m["importance"])
        r = await client.patch(
            f"/api/v1/items/{low['id']}",
            json={"version": low["version"], "dismissed": True},
        )
        assert r.status_code == 200
        detail = r.json()
        # Edit a question that belongs to an item that will stay open.
        q = next((q for q in detail["questions"] if q["item_id"] != target["id"]), None)
        if q is None:
            q = detail["questions"][0]
        r = await client.patch(
            f"/api/v1/questions/{q['id']}",
            json={"user_text": "Our custom question to the client?", "included": True},
        )
        assert r.status_code == 200
        detail = r.json()
        # Confirming any open item (here we answer the edited point's neighbour or add a line
        # that closes a missing decision) triggers rediscovery.
        other_missing = next(
            (m for m in detail["missing"] if m["id"] != low["id"] and m["importance"] <= 2), None
        )
        if other_missing is not None:
            r = await client.post(
                f"/api/v1/items/{other_missing['id']}/confirm",
                json={"version": other_missing["version"], "answer": "Answered"},
            )
            assert r.status_code == 200, r.text
        detail = (await client.get(f"/api/v1/projects/{detail['id']}")).json()
        dismissed_low = next(m for m in detail["missing"] if m["id"] == low["id"])
        assert dismissed_low["dismissed"] is True
        t = next(u for u in detail["unclear"] if u["id"] == target["id"])
        assert t["user_text"] == "Reworded open point"
        if q["item_id"] != other_missing["id"] if other_missing else True:
            custom_q = next(
                (qq for qq in detail["questions"] if qq["item_id"] == q["item_id"]), None
            )
            if custom_q is not None:
                assert custom_q["user_text"] == "Our custom question to the client?"
                assert custom_q["included"] is True


async def test_contradiction_vs_tension_and_resolving(client_app):
    fake = ApiLLM()
    fake.claims = [
        raw_claim(
            "deliverable",
            "It should have 5 pages.",
            "5 pages",
            concept="page_list",
            value_type="count",
            value_text="5",
        ),
        raw_claim(
            "deliverable",
            "It should have 2 pages.",
            "2 pages",
            concept="page_list",
            value_type="count",
            value_text="2",
        ),
    ]
    fake.pairs = [("c1", "c2", "conflict")]
    async with client_app(fake) as (client, _):
        _, detail = await make_project(client, "We want 5 pages. Later someone wrote 2 pages.")
        assert detail["conflicts"], detail["unclear"]
        conflict = detail["conflicts"][0]
        assert conflict["nature"] == "contradiction"
        item = next(u for u in detail["unclear"] if u["id"] == conflict["item_id"])
        assert item["reason_code"] == "conflicting"
        assert not any(c["statement"] == "It should have 5 pages." for c in detail["confirmed"])

        r = await client.post(
            f"/api/v1/conflicts/{conflict['id']}/resolve", json={"choice": "kept_a"}
        )
        assert r.status_code == 200, r.text
        after = r.json()
        assert after["conflicts"] == []
        settled = next(c for c in after["confirmed"] if c["id"] == item["id"])
        assert settled["user_text"] == conflict["side_a"]["statement"]

        fake.claims = [
            raw_claim("deliverable", "It must be simple.", "simple"),
            raw_claim("feature", "It must have many features.", "many features"),
        ]
        fake.pairs = [("c1", "c2", "tension")]
        _, detail = await make_project(client, "Keep it simple with many features.")
        assert detail["conflicts"]
        soft = detail["conflicts"][0]
        assert soft["nature"] == "possible_contradiction"
        soft_item = next(u for u in detail["unclear"] if u["id"] == soft["item_id"])
        assert soft_item["reason_code"] == "tension"
        # Both underlying claims keep their own status; neither is called a hard conflict.
        underlying = [
            u
            for u in detail["unclear"]
            if u["statement"] in ("It must be simple.", "It must have many features.")
        ]
        assert len(underlying) == 2
        assert all(u["reason_code"] == "vague_term" for u in underlying)


async def test_schedule_risk_is_distinct_from_contradiction(client_app):
    fake = ApiLLM()
    fake.claims = [
        raw_claim("timeline", "Launch in 10 days.", "Launch in 10 days.", concept="deadline"),
        raw_claim(
            "content", "Content will arrive after 15 days.", "Content will arrive after 15 days."
        ),
    ]
    async with client_app(fake) as (client, _):
        _, detail = await make_project(
            client, "Launch in 10 days, but content will arrive after 15 days."
        )
        assert detail["conflicts"]
        risk = detail["conflicts"][0]
        assert risk["nature"] == "schedule_risk"
        item = next(u for u in detail["unclear"] if u["id"] == risk["item_id"])
        assert item["reason_code"] == "schedule_risk"
        q = next((q for q in detail["questions"] if q["item_id"] == item["id"]), None)
        assert q is not None and q["score_parts"]["bonus"] == 4
        # Both original claims stay on their own merits (schedule risk never flips them).
        assert not any(u["reason_code"] == "conflicting" for u in detail["unclear"])


async def test_exclusions_never_enter_to_do(client_app):
    fake = ApiLLM()
    fake.claims = [
        raw_claim("deliverable", "A website is needed.", "website"),
        raw_claim("feature", "No blog is wanted.", "no blog", modality="negated"),
    ]
    async with client_app(fake) as (client, _):
        _, detail = await make_project(client, "We need a website, and no blog please.")
        exclusions = [c for c in detail["confirmed"] if c["is_exclusion"]]
        assert exclusions
        brief = (
            await client.get(f"/api/v1/projects/{detail['id']}/export?part=brief&format=text")
        ).json()["content"]
        assert "Not included:" in brief
        checklist = (
            await client.get(f"/api/v1/projects/{detail['id']}/export?part=checklist&format=text")
        ).json()["content"]
        to_do = checklist.split("To do:")[1].split("Not included:")[0]
        assert "No blog" not in to_do


async def test_limited_mode_confirms_nothing(client_app):
    fake = ApiLLM()
    fake.fail_extract = "rate_limited"
    async with client_app(fake) as (client, _):
        _, detail = await make_project(client, TEXT)
        assert detail["run"]["state"] == "done_limited"
        assert detail["run"]["limited_reason"]
        assert detail["run"]["can_retry"] is True
        assert detail["confirmed"] == []
        assert detail["summary"]["confirmed"] == 0
        brief = (
            await client.get(f"/api/v1/projects/{detail['id']}/export?part=brief&format=text")
        ).json()["content"]
        assert "partial check" in brief


async def test_limits_and_request_length_validation(client_app):
    fake = ApiLLM()
    async with client_app(fake, runs_per_hour=50, daily_run_limit=3) as (client, _):
        r = await client.post("/api/v1/projects", json={"request_text": "tiny"})
        assert r.status_code == 422 and r.json()["error"]["code"] == "REQUEST_TOO_SHORT"
        r = await client.post("/api/v1/projects", json={"request_text": "a" * 6001})
        assert r.status_code == 422 and r.json()["error"]["code"] == "REQUEST_TOO_LONG"

        for _ in range(3):
            r = await client.post("/api/v1/projects", json={"request_text": TEXT})
            assert r.status_code == 202
        r = await client.post("/api/v1/projects", json={"request_text": TEXT})
        assert r.status_code == 429
        assert int(r.headers["retry-after"]) > 0
        assert r.json()["error"]["code"] == "DAILY_LIMIT"


async def test_sample_cache_reused_across_workspaces(client_app):
    fake = ApiLLM()
    sample = builtin_samples()[0]
    async with client_app(fake, daily_run_limit=1) as (client, app):
        r = await client.post("/api/v1/projects", json={"request_text": sample.text})
        first_id = r.json()["project_id"]
        first = await wait_done(client, first_id)
        assert first["run"]["state"] == "done"
        first_calls = len(fake.calls)

        # Daily limit is 1 of 1 used; cached samples are still served, without model calls.
        r = await client.post("/api/v1/projects", json={"request_text": sample.text})
        assert r.status_code == 202, r.text
        assert r.json()["run"]["state"] == "done"
        assert "sample_result_reused" in r.json()["run"]["notices"]
        assert len(fake.calls) == first_calls

        visitor = new_visitor(app)
        try:
            r = await visitor.post("/api/v1/projects", json={"request_text": sample.text})
            assert r.status_code == 202
            assert r.json()["run"]["state"] == "done"
        finally:
            await visitor.aclose()


async def test_workspace_isolation_deletion_and_origin_check(client_app):
    fake = ApiLLM()
    async with client_app(fake) as (client, app):
        pid, _ = await make_project(client, TEXT)
        visitor = new_visitor(app)
        try:
            r = await visitor.get(f"/api/v1/projects/{pid}")
            assert r.status_code == 404
            r = await visitor.post("/api/v1/projects", json={"request_text": TEXT})
            assert r.status_code == 202
        finally:
            await visitor.aclose()

        r = await client.post(
            "/api/v1/projects",
            json={"request_text": TEXT},
            headers={"Origin": "https://evil.example"},
        )
        assert r.status_code == 400

        r = await client.delete("/api/v1/workspace")
        assert r.status_code == 204
        r = await client.get(f"/api/v1/projects/{pid}")
        assert r.status_code == 404


async def test_ready_endpoint_reports_key_flag_without_revealing_it(client_app):
    fake = ApiLLM()
    async with client_app(fake, groq_api_key=SecretStr("gsk_super_secret")) as (client, _):
        r = await client.get("/api/v1/ready")
        assert r.status_code == 200
        assert r.json() == {"status": "ok", "model_key_configured": True}
        assert "gsk_super_secret" not in r.text
