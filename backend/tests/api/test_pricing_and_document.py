"""Tests for the $0 Market Value Estimator, Workspace Profile, and Final Requirements Document."""

import pytest

from app.services.samples import samples
from tests.api.conftest import ApiLLM, make_project


@pytest.mark.asyncio
async def test_market_estimate_auto_detects_currency_rush_and_budget(client_app) -> None:
    async with client_app(ApiLLM()) as (client, _app):
        bakery = samples()[1]
        project_id, _ = await make_project(client, bakery.text)

        res = await client.post(f"/api/v1/projects/{project_id}/estimate", json={})
        assert res.status_code == 200
        est = res.json()

        # Bakery sample mentions ₹40,000, "ASAP", and "pay by card on the site"
        assert est["region"] == "india"
        assert est["currency"] == "INR"
        assert est["currency_symbol"] == "₹"
        assert est["rush_detected"] is True
        assert est["rush_applied"] is True
        assert est["floor_price"] < est["recommended_price"] < est["ceiling_price"]
        assert est["total_hours_min"] > 0 and est["total_hours_max"] > est["total_hours_min"]
        assert any(li["id"] == "online_payments" for li in est["line_items"])
        assert any(li["id"] == "rush_surcharge" for li in est["line_items"])
        assert est["budget_comparison"] is not None
        assert est["budget_comparison"]["client_budget_amount"] == 40000
        assert est["budget_comparison"]["suggested_reply"]
        assert len(est["unpriced_risks"]) > 0

        # Switching to US Senior without rush recalculates cleanly at $0
        res_us = await client.post(
            f"/api/v1/projects/{project_id}/estimate",
            json={"region": "us", "tier": "senior", "include_rush": False},
        )
        assert res_us.status_code == 200
        est_us = res_us.json()
        assert est_us["currency"] == "USD"
        assert est_us["hourly_rate"] == 145
        assert est_us["rush_applied"] is False
        assert not any(li["id"] == "rush_surcharge" for li in est_us["line_items"])


@pytest.mark.asyncio
async def test_complex_project_prices_higher_than_simple_site(client_app) -> None:
    async with client_app(ApiLLM()) as (client, _app):
        simple_id, _ = await make_project(client, samples()[0].text)
        ai_text = (
            "We need an AI-powered customer support web app with a RAG chatbot, "
            "human escalation queue, admin dashboard, and Stripe payments."
        )
        ai_id, _ = await make_project(client, ai_text)

        est_simple = (
            await client.post(
                f"/api/v1/projects/{simple_id}/estimate",
                json={"region": "global", "tier": "mid", "include_rush": False},
            )
        ).json()
        est_ai = (
            await client.post(
                f"/api/v1/projects/{ai_id}/estimate",
                json={"region": "global", "tier": "mid", "include_rush": False},
            )
        ).json()

        assert any(li["id"] == "ai_rag_chatbot" for li in est_ai["line_items"])
        assert any(li["id"] == "human_escalation" for li in est_ai["line_items"])
        assert est_ai["recommended_price"] > est_simple["recommended_price"]


@pytest.mark.asyncio
async def test_workspace_profile_and_final_requirements_document(client_app) -> None:
    async with client_app(ApiLLM()) as (client, _app):
        project_id, _ = await make_project(client, samples()[1].text)

        # Save freelancer branding & pricing profile
        patch = await client.patch(
            "/api/v1/workspace/profile",
            json={
                "freelancer_name": "Sohan Dev",
                "studio_name": "PixelCraft Studio",
                "contact_email": "sohan@pixelcraft.dev",
                "default_region": "india",
                "default_tier": "senior",
                "payment_terms": "50% upfront, 50% on launch",
                "quote_validity_days": 21,
            },
        )
        assert patch.status_code == 200
        profile = patch.json()
        assert profile["studio_name"] == "PixelCraft Studio"
        assert profile["default_tier"] == "senior"

        # Default final document (pricing hidden by default)
        doc_private = (
            await client.post(
                f"/api/v1/projects/{project_id}/document",
                json={"include_pricing": False, "client_name": "Modern Crumb Bakery"},
            )
        ).json()
        assert doc_private["studio_name"] == "PixelCraft Studio"
        assert doc_private["client_name"] == "Modern Crumb Bakery"
        assert doc_private["include_pricing"] is False
        assert doc_private["estimate"] is None
        assert "Commercial Quote" not in doc_private["markdown"]
        assert "To be confirmed" in doc_private["markdown"]
        assert "<!doctype html>" in doc_private["html"].lower()
        assert "Approval &amp; Sign-Off" in doc_private["html"]

        # Final document with pricing & custom price included
        doc_quoted = (
            await client.post(
                f"/api/v1/projects/{project_id}/document",
                json={
                    "include_pricing": True,
                    "custom_price_override": 48000,
                    "region": "india",
                    "tier": "mid",
                },
            )
        ).json()
        assert doc_quoted["include_pricing"] is True
        assert doc_quoted["quoted_price"] == 48000
        assert doc_quoted["estimate"] is not None
        assert "Commercial Quote" in doc_quoted["markdown"]
        assert "₹48,000" in doc_quoted["markdown"]
        assert "₹48,000" in doc_quoted["html"]
        assert "50% upfront, 50% on launch" in doc_quoted["markdown"]
