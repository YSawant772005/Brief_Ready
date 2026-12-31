"""Deterministic ($0 LLM) freelancer market value & quote estimator + workspace profile."""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import cast

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.tables import WorkspaceProfile, utcnow
from app.schemas.api import (
    BudgetComparison,
    EstimateRequest,
    ExperienceTier,
    MarketEstimateView,
    MarketRegion,
    PriceLineItem,
    ProjectDetail,
    UpdateWorkspaceProfile,
    WorkspaceProfileView,
)
from app.schemas.enums import Category, ProjectType
from app.services import rag


@dataclass(frozen=True)
class RegionSpec:
    label: str
    currency: str
    symbol: str
    rates: dict[ExperienceTier, int]
    round_step: int
    usd_per_unit: float  # approximate FX for cross-currency budget comparison


REGIONS: dict[MarketRegion, RegionSpec] = {
    "india": RegionSpec(
        label="India",
        currency="INR",
        symbol="₹",
        rates={"junior": 700, "mid": 1400, "senior": 2500, "agency": 4000},
        round_step=500,
        usd_per_unit=1 / 85.0,
    ),
    "global": RegionSpec(
        label="Global Remote",
        currency="USD",
        symbol="$",
        rates={"junior": 25, "mid": 50, "senior": 85, "agency": 130},
        round_step=50,
        usd_per_unit=1.0,
    ),
    "us": RegionSpec(
        label="United States",
        currency="USD",
        symbol="$",
        rates={"junior": 50, "mid": 95, "senior": 145, "agency": 210},
        round_step=100,
        usd_per_unit=1.0,
    ),
    "uk": RegionSpec(
        label="United Kingdom",
        currency="GBP",
        symbol="£",
        rates={"junior": 35, "mid": 65, "senior": 105, "agency": 155},
        round_step=50,
        usd_per_unit=1.27,
    ),
    "eu": RegionSpec(
        label="Europe",
        currency="EUR",
        symbol="€",
        rates={"junior": 35, "mid": 65, "senior": 105, "agency": 155},
        round_step=50,
        usd_per_unit=1.08,
    ),
}

TIER_LABELS: dict[ExperienceTier, str] = {
    "junior": "Junior Freelancer",
    "mid": "Mid-Level Freelancer",
    "senior": "Senior Specialist",
    "agency": "Boutique Agency",
}

BASE_HOURS: dict[ProjectType, tuple[int, int, str]] = {
    ProjectType.DESIGN_ONLY: (
        12,
        20,
        "Discovery, wireframes, visual system, and responsive design handoff",
    ),
    ProjectType.WEBSITE: (
        16,
        26,
        "Responsive layout, core pages, SEO metadata, QA, and launch setup",
    ),
    ProjectType.ECOMMERCE: (
        30,
        48,
        "Storefront architecture, product catalogue, cart flow, and launch QA",
    ),
    ProjectType.WEB_APP: (
        48,
        78,
        "Frontend app shell, backend API, database schema, deployment, and QA",
    ),
    ProjectType.MOBILE_APP: (
        64,
        105,
        "Mobile UI architecture, navigation, API layer, device QA, and build packaging",
    ),
    ProjectType.PROJECT: (
        22,
        36,
        "Core project architecture, implementation baseline, QA, and handover",
    ),
}


@dataclass(frozen=True)
class FeatureDriver:
    id: str
    label: str
    category: str
    hours_min: int
    hours_max: int
    note: str
    pattern: re.Pattern[str]


FEATURE_DRIVERS: tuple[FeatureDriver, ...] = (
    FeatureDriver(
        id="ai_rag_chatbot",
        label="AI / LLM Chatbot & Knowledge Retrieval",
        category="AI & Automation",
        hours_min=22,
        hours_max=38,
        note="LLM integration, document retrieval (RAG), guardrails, prompt tuning, and testing",
        pattern=re.compile(
            r"\b(ai[- ]?powered|chatbot|chat bot|rag|llm|openai|groq|claude|gemini|"
            r"knowledge base|retrieve relevant|customer queries|ai agent|ai assistant)\b",
            re.IGNORECASE,
        ),
    ),
    FeatureDriver(
        id="human_escalation",
        label="Human Handoff & Support Escalation Queue",
        category="Workflows",
        hours_min=10,
        hours_max=18,
        note="Escalation routing, agent inbox/status transitions, and conversation handoff",
        pattern=re.compile(
            r"\b(escalat\w+|human (agent|rep|representative|support)|"
            r"live agent|handoff|ticket\w*)\b",
            re.IGNORECASE,
        ),
    ),
    FeatureDriver(
        id="online_payments",
        label="Online Payments & Checkout Integration",
        category="Payments",
        hours_min=10,
        hours_max=16,
        note="Payment gateway (Stripe/Razorpay/UPI/card), webhooks, receipts, and error states",
        pattern=re.compile(
            r"\b(pay by card|online payment|stripe|razorpay|paypal|upi|checkout|payment gateway|"
            r"order\w* online|sell online)\b",
            re.IGNORECASE,
        ),
    ),
    FeatureDriver(
        id="booking_scheduling",
        label="Appointment Booking & Calendar Scheduling",
        category="Scheduling",
        hours_min=12,
        hours_max=20,
        note="Time-slot availability, booking confirmation flow, and conflict prevention",
        pattern=re.compile(
            r"\b(book\w* appointment|appointment\w*|calendar|booking system|"
            r"time ?slot|schedul\w+)\b",
            re.IGNORECASE,
        ),
    ),
    FeatureDriver(
        id="auth_roles",
        label="User Authentication & Role Permissions",
        category="Security",
        hours_min=10,
        hours_max=18,
        note="Sign-up/login, password reset, session security, and role-based access control",
        pattern=re.compile(
            r"\b(login|sign ?in|authentication|user roles|permissions|rbac|oauth|accounts?)\b",
            re.IGNORECASE,
        ),
    ),
    FeatureDriver(
        id="admin_dashboard",
        label="Admin Dashboard & Management Portal",
        category="Admin",
        hours_min=14,
        hours_max=24,
        note="CRUD tables, order/content management views, and basic metrics",
        pattern=re.compile(
            r"\b(admin|dashboard|portal|back ?office|cms|manage orders|inventory|analytics)\b",
            re.IGNORECASE,
        ),
    ),
    FeatureDriver(
        id="notifications",
        label="SMS / WhatsApp / Email Notifications",
        category="Notifications",
        hours_min=6,
        hours_max=12,
        note="Automated transactional alerts, provider integration (Twilio/Resend), and templates",
        pattern=re.compile(
            r"\b(sms|reminder\w*|whatsapp|push notification|email notification|alerts?)\b",
            re.IGNORECASE,
        ),
    ),
    FeatureDriver(
        id="integrations",
        label="Third-Party API & CRM Integrations",
        category="Integrations",
        hours_min=10,
        hours_max=18,
        note="External API sync, webhook handlers, retries, and credential config",
        pattern=re.compile(
            r"\b(integrat\w+|crm|salesforce|hubspot|zapier|webhook|erp|shopify|sync with)\b",
            re.IGNORECASE,
        ),
    ),
    FeatureDriver(
        id="multilingual",
        label="Multi-Language / Localization Support",
        category="Localization",
        hours_min=8,
        hours_max=14,
        note="Language switcher, translation keys, and responsive text layout checks",
        pattern=re.compile(
            r"\b(multi[- ]?lang\w+|bilingual|translat\w+|locali[sz]\w+|hindi|spanish|french)\b",
            re.IGNORECASE,
        ),
    ),
    FeatureDriver(
        id="cross_platform_mobile",
        label="iOS + Android Cross-Platform Release",
        category="Mobile Release",
        hours_min=14,
        hours_max=24,
        note="Store metadata, signing, push setup, and App Store / Play Store submission prep",
        pattern=re.compile(
            r"\b(ios and android|android and ios|both platforms|app store|play store)\b",
            re.IGNORECASE,
        ),
    ),
)

_RUSH_RE = re.compile(
    r"\b(asap|urgent\w*|quickly|immediately|right away|next week|this week|in a few days|"
    r"tomorrow|rush)\b",
    re.IGNORECASE,
)

_PAGE_COUNT_RE = re.compile(r"\b(\d{1,2})\s*(pages?|screens?)\b", re.IGNORECASE)

_BUDGET_RE = re.compile(
    r"(?:(?P<sym>₹|\$|£|€)\s*|(?P<code1>inr|rs\.?|usd|gbp|eur)\s*)"
    r"(?P<num>\d+(?:[,\d]*)(?:\.\d+)?)\s*(?P<suffix>k|lakh|lakhs|l|m)?\b"
    r"|\b(?P<num2>\d+(?:[,\d]*)(?:\.\d+)?)\s*(?P<suffix2>k|lakh|lakhs)?\s*"
    r"(?P<code2>inr|rs\.?|rupees|usd|dollars|gbp|pounds|eur|euros)\b",
    re.IGNORECASE,
)


def _round_price(amount: float, step: int) -> int:
    if amount <= 0:
        return step
    return max(step, int(round(amount / step) * step))


def format_money(amount: int, symbol: str, currency: str) -> str:
    if currency == "INR":
        # Indian numbering system (e.g., 1,25,000)
        s = str(abs(int(amount)))
        if len(s) > 3:
            last3 = s[-3:]
            rest = s[:-3]
            parts: list[str] = []
            while len(rest) > 2:
                parts.append(rest[-2:])
                rest = rest[:-2]
            if rest:
                parts.append(rest)
            formatted = ",".join(reversed(parts)) + "," + last3
        else:
            formatted = s
        return f"{'-' if amount < 0 else ''}{symbol}{formatted}"
    return f"{symbol}{amount:,}"


def _detect_currency_from_text(text: str) -> tuple[str, str, MarketRegion] | None:
    if "₹" in text or re.search(r"\b(inr|rs\.?|rupees|lakh|lakhs)\b", text, re.IGNORECASE):
        return ("INR", "₹", "india")
    if "£" in text or re.search(r"\b(gbp|pounds)\b", text, re.IGNORECASE):
        return ("GBP", "£", "uk")
    if "€" in text or re.search(r"\b(eur|euros)\b", text, re.IGNORECASE):
        return ("EUR", "€", "eu")
    if "$" in text or re.search(r"\b(usd|dollars)\b", text, re.IGNORECASE):
        return ("USD", "$", "global")
    return None


def _parse_client_budget(detail: ProjectDetail) -> tuple[str, int, str, str] | None:
    """Extract stated client budget from confirmed/unclear budget items or raw request."""
    candidates: list[str] = []
    for item in detail.confirmed:
        if not item.dismissed and not item.is_exclusion and item.category == Category.BUDGET:
            candidates.append(item.user_text or item.statement)
    for item in detail.unclear:
        if not item.dismissed and item.category == Category.BUDGET:
            candidates.append(item.user_text or item.statement)
    candidates.append(detail.request_text)

    for text in candidates:
        m = _BUDGET_RE.search(text)
        if not m:
            continue
        raw = m.group(0).strip()
        num_str = (m.group("num") or m.group("num2") or "").replace(",", "")
        suffix = (m.group("suffix") or m.group("suffix2") or "").casefold()
        sym = m.group("sym") or ""
        code = (m.group("code1") or m.group("code2") or "").casefold().rstrip(".")

        try:
            val = float(num_str)
        except ValueError:
            continue

        if suffix == "k":
            val *= 1_000
        elif suffix in {"lakh", "lakhs", "l"}:
            val *= 100_000
        elif suffix == "m":
            val *= 1_000_000

        amount = int(round(val))
        if amount <= 0:
            continue

        if sym == "₹" or code in {"inr", "rs", "rupees"}:
            return (raw, amount, "INR", "₹")
        if sym == "£" or code in {"gbp", "pounds"}:
            return (raw, amount, "GBP", "£")
        if sym == "€" or code in {"eur", "euros"}:
            return (raw, amount, "EUR", "€")
        return (raw, amount, "USD", "$")
    return None


def _convert_currency(amount: int, from_currency: str, to_region: RegionSpec) -> int:
    if from_currency == to_region.currency:
        return amount
    usd_rates = {"INR": 1 / 85.0, "USD": 1.0, "GBP": 1.27, "EUR": 1.08}
    in_usd = amount * usd_rates.get(from_currency, 1.0)
    return int(round(in_usd / to_region.usd_per_unit))


def _profile_view(profile: WorkspaceProfile | None) -> WorkspaceProfileView:
    if profile is None:
        return WorkspaceProfileView()
    region = profile.default_region if profile.default_region in REGIONS else "india"
    tier = profile.default_tier if profile.default_tier in TIER_LABELS else "mid"
    return WorkspaceProfileView(
        freelancer_name=profile.freelancer_name,
        studio_name=profile.studio_name,
        contact_email=profile.contact_email,
        default_region=cast(MarketRegion, region),
        default_tier=cast(ExperienceTier, tier),
        custom_hourly_rate=profile.custom_hourly_rate,
        payment_terms=profile.payment_terms,
        quote_validity_days=profile.quote_validity_days,
    )


async def get_workspace_profile(session: AsyncSession, workspace_id: str) -> WorkspaceProfileView:
    profile = await session.scalar(
        select(WorkspaceProfile).where(WorkspaceProfile.workspace_id == workspace_id)
    )
    return _profile_view(profile)


async def update_workspace_profile(
    session: AsyncSession, workspace_id: str, body: UpdateWorkspaceProfile
) -> WorkspaceProfileView:
    profile = await session.scalar(
        select(WorkspaceProfile).where(WorkspaceProfile.workspace_id == workspace_id)
    )
    if profile is None:
        profile = WorkspaceProfile(workspace_id=workspace_id)
        session.add(profile)

    if body.freelancer_name is not None:
        profile.freelancer_name = body.freelancer_name
    if body.studio_name is not None:
        profile.studio_name = body.studio_name
    if body.contact_email is not None:
        profile.contact_email = body.contact_email
    if body.default_region is not None:
        profile.default_region = body.default_region
    if body.default_tier is not None:
        profile.default_tier = body.default_tier
    if body.clear_hourly_rate:
        profile.custom_hourly_rate = None
    elif body.custom_hourly_rate is not None:
        profile.custom_hourly_rate = body.custom_hourly_rate
    if body.payment_terms is not None:
        profile.payment_terms = body.payment_terms
    if body.quote_validity_days is not None:
        profile.quote_validity_days = body.quote_validity_days
    profile.updated_at = utcnow()
    await session.commit()
    await session.refresh(profile)
    return _profile_view(profile)


async def compute_estimate(
    session: AsyncSession,
    workspace_id: str,
    detail: ProjectDetail,
    body: EstimateRequest | None = None,
) -> MarketEstimateView:
    """Compute a transparent, deterministic ($0) freelancer market valuation."""
    req = body or EstimateRequest()
    profile = await get_workspace_profile(session, workspace_id)

    # Auto-detect currency/region from client text if user didn't override
    detected = _detect_currency_from_text(detail.request_text)
    if req.region is not None:
        region_id: MarketRegion = req.region
    elif detected is not None:
        region_id = detected[2]
    else:
        region_id = profile.default_region

    tier: ExperienceTier = req.tier or profile.default_tier
    region = REGIONS[region_id]

    if req.hourly_rate_override is not None:
        hourly_rate = req.hourly_rate_override
    elif profile.custom_hourly_rate is not None and req.region is None:
        hourly_rate = profile.custom_hourly_rate
    else:
        hourly_rate = region.rates[tier]

    ptype = detail.project_type.id
    base_min, base_max, base_note = BASE_HOURS.get(ptype, BASE_HOURS[ProjectType.PROJECT])

    line_items: list[PriceLineItem] = [
        PriceLineItem(
            id="base_scope",
            label=f"Core {detail.project_type.label} Foundation",
            category="Base Scope",
            source="base",
            hours_min=base_min,
            hours_max=base_max,
            amount_min=_round_price(base_min * hourly_rate, region.round_step),
            amount_max=_round_price(base_max * hourly_rate, region.round_step),
            note=base_note,
        )
    ]

    active_confirmed = [i for i in detail.confirmed if not i.dismissed and not i.is_exclusion]
    active_unclear = [i for i in detail.unclear if not i.dismissed]
    active_missing = [i for i in detail.missing if not i.dismissed]

    # Combine confirmed text + request text (excluding explicit exclusions) for complexity signals
    corpus_parts = [detail.request_text] + [i.user_text or i.statement for i in active_confirmed]
    corpus = "\n".join(corpus_parts)

    # Detect page / screen scale adjustment
    page_matches = [int(m.group(1)) for m in _PAGE_COUNT_RE.finditer(corpus)]
    if page_matches:
        # Use the latest mentioned page count (handles "5 pages ... actually 3 pages")
        pages = page_matches[-1]
        if pages >= 6:
            extra_pages = pages - 4
            p_min = extra_pages * 2
            p_max = extra_pages * 4
            line_items.append(
                PriceLineItem(
                    id="page_scale",
                    label=f"Extended Page / Screen Volume ({pages} pages)",
                    category="Scope Scale",
                    source="feature_driver",
                    hours_min=p_min,
                    hours_max=p_max,
                    amount_min=_round_price(p_min * hourly_rate, region.round_step),
                    amount_max=_round_price(p_max * hourly_rate, region.round_step),
                    note=(
                        "Additional layout, responsive QA, and content integration "
                        "beyond a 4-page baseline"
                    ),
                )
            )

    matched_driver_ids: set[str] = set()
    for driver in FEATURE_DRIVERS:
        if driver.pattern.search(corpus):
            matched_driver_ids.add(driver.id)
            line_items.append(
                PriceLineItem(
                    id=driver.id,
                    label=driver.label,
                    category=driver.category,
                    source="feature_driver",
                    hours_min=driver.hours_min,
                    hours_max=driver.hours_max,
                    amount_min=_round_price(driver.hours_min * hourly_rate, region.round_step),
                    amount_max=_round_price(driver.hours_max * hourly_rate, region.round_step),
                    note=driver.note,
                )
            )

    # Add modest incremental effort for extra confirmed deliverables/features beyond matched drivers
    feature_cats = {Category.DELIVERABLE, Category.FEATURE, Category.DESIGN, Category.QUALITY}
    extra_confirmed = [i for i in active_confirmed if i.category in feature_cats]
    uncovered_count = max(0, len(extra_confirmed) - max(1, len(matched_driver_ids)))
    if uncovered_count > 0:
        capped = min(uncovered_count, 6)
        c_min = capped * 3
        c_max = capped * 5
        line_items.append(
            PriceLineItem(
                id="confirmed_deliverables",
                label=f"Additional Confirmed Features ({capped})",
                category="Confirmed Scope",
                source="confirmed",
                hours_min=c_min,
                hours_max=c_max,
                amount_min=_round_price(c_min * hourly_rate, region.round_step),
                amount_max=_round_price(c_max * hourly_rate, region.round_step),
                note="Quote-verified functional & design deliverables beyond the core template",
            )
        )

    # Rush / tight timeline detection
    rush_match = _RUSH_RE.search(corpus)
    rush_detected = rush_match is not None
    rush_reason = (
        f'Client message mentions "{rush_match.group(0)}" — tight turnaround '
        "usually commands a +25% rush buffer."
        if rush_match
        else None
    )
    rush_applied = rush_detected if req.include_rush is None else req.include_rush

    hours_min = sum(item.hours_min for item in line_items)
    hours_max = sum(item.hours_max for item in line_items)

    raw_min = hours_min * hourly_rate
    raw_max = hours_max * hourly_rate

    if rush_applied:
        rush_min = _round_price(raw_min * 0.25, region.round_step)
        rush_max = _round_price(raw_max * 0.25, region.round_step)
        line_items.append(
            PriceLineItem(
                id="rush_surcharge",
                label="Priority / Rush Turnaround (+25%)",
                category="Timeline Buffer",
                source="rush",
                hours_min=0,
                hours_max=0,
                amount_min=rush_min,
                amount_max=rush_max,
                note=rush_reason or "Expedited schedule priority and weekend/overtime buffer",
            )
        )
        raw_min *= 1.25
        raw_max *= 1.25

    floor_price = _round_price(raw_min, region.round_step)
    ceiling_price = _round_price(raw_max, region.round_step)
    recommended_price = _round_price((raw_min * 0.45) + (raw_max * 0.55), region.round_step)
    if recommended_price < floor_price:
        recommended_price = floor_price
    if ceiling_price <= recommended_price:
        ceiling_price = recommended_price + region.round_step

    # Confidence & Unpriced Scope Risk (Golden Rule transparency!)
    high_missing = [m for m in active_missing if m.importance >= 4]
    open_risk_count = len(active_unclear) + len(high_missing)
    total_scope_signals = max(1, len(active_confirmed) + open_risk_count)
    readiness = len(active_confirmed) / total_scope_signals
    confidence_score = max(25, min(95, int(round(30 + readiness * 65))))
    uncertainty_pct = max(10, min(40, int(round(10 + (1 - readiness) * 30))))

    unpriced_risks: list[str] = []
    for conflict in detail.conflicts:
        unpriced_risks.append(f"Conflict: {conflict.explanation or conflict.side_a.statement}")
    for u in active_unclear:
        if u.conflict_id is None:
            unpriced_risks.append(f"Unclear: {u.user_text or u.statement}")
    for m in sorted(high_missing, key=lambda x: -x.importance)[:5]:
        unpriced_risks.append(f"Unconfirmed decision: {m.user_text or m.statement}")
    unpriced_risks = unpriced_risks[:7]

    # Client Budget Reality Check
    budget_comparison: BudgetComparison | None = None
    parsed_budget = _parse_client_budget(detail)
    if parsed_budget is not None:
        raw_budget, raw_amt, b_curr, _b_sym = parsed_budget
        comparable_amt = _convert_currency(raw_amt, b_curr, region)
        rec_fmt = format_money(recommended_price, region.symbol, region.currency)
        floor_fmt = format_money(floor_price, region.symbol, region.currency)
        ceil_fmt = format_money(ceiling_price, region.symbol, region.currency)
        client_fmt = format_money(comparable_amt, region.symbol, region.currency)

        if comparable_amt >= ceiling_price:
            status = "generous"
            verdict = (
                f"Strong budget — {client_fmt} comfortably covers the full scope "
                "plus a quality buffer."
            )
            reply = (
                f"Thanks for sharing your {raw_budget} budget — that fits this scope nicely. "
                f"Once we lock in the remaining details, I can share a fixed milestone plan "
                f"at {rec_fmt} with full testing and post-launch handover included."
            )
        elif comparable_amt >= floor_price:
            status = "healthy"
            verdict = (
                f"Healthy match — {client_fmt} sits right inside the safe market range "
                f"({floor_fmt}–{ceil_fmt})."
            )
            reply = (
                f"Your {raw_budget} budget works well for the core scope. "
                f"Before locking a fixed quote around {client_fmt}, let's confirm the open items "
                "so there are zero surprises on timeline or add-ons."
            )
        elif comparable_amt >= int(floor_price * 0.72):
            status = "tight"
            verdict = (
                f"Tight budget — market floor is {floor_fmt} (recommended {rec_fmt}). "
                "Consider trimming scope for Phase 1."
            )
            reply = (
                f"Thanks for sharing your {raw_budget} budget! For everything discussed, "
                f"the typical market rate is around {rec_fmt}. We can fit {raw_budget} cleanly "
                "by launching a focused Phase 1 MVP first and keeping add-ons for Phase 2."
            )
        else:
            status = "under_budget"
            verdict = (
                f"Under-budget alert — {client_fmt} is significantly below the "
                f"{floor_fmt} safe floor (recommended {rec_fmt})."
            )
            reply = (
                f"Thanks for being upfront about your {raw_budget} budget. Based on the "
                f"features requested, a realistic market quote is {floor_fmt}–{rec_fmt}. "
                f"Would you like to adjust the budget, or trim Phase 1 to fit {raw_budget}?"
            )

        budget_comparison = BudgetComparison(
            client_budget_raw=raw_budget,
            client_budget_amount=comparable_amt,
            currency=region.currency,
            currency_symbol=region.symbol,
            status=status,
            verdict=verdict,
            suggested_reply=reply,
        )

    # Pull $0 RAG precedents (past projects or uploaded rate cards)
    rag_query = (
        f"{detail.project_type.label} {detail.title} budget price quote cost rate "
        + " ".join(i.statement for i in active_confirmed[:4])
    )
    rag_precedents = await rag.retrieve_chunks(
        session,
        workspace_id,
        rag_query,
        top_k=3,
        exclude_project_id=detail.id,
    )

    weeks_min = round(max(0.5, hours_min / 25.0), 1)
    weeks_max = round(max(weeks_min + 0.5, hours_max / 20.0), 1)

    return MarketEstimateView(
        project_id=detail.id,
        project_type_label=detail.project_type.label,
        region=region_id,
        region_label=region.label,
        currency=region.currency,
        currency_symbol=region.symbol,
        tier=tier,
        tier_label=TIER_LABELS[tier],
        hourly_rate=hourly_rate,
        floor_price=floor_price,
        recommended_price=recommended_price,
        ceiling_price=ceiling_price,
        total_hours_min=hours_min,
        total_hours_max=hours_max,
        estimated_weeks_min=weeks_min,
        estimated_weeks_max=weeks_max,
        confidence_score=confidence_score,
        uncertainty_pct=uncertainty_pct,
        rush_detected=rush_detected,
        rush_applied=rush_applied,
        rush_reason=rush_reason,
        line_items=line_items,
        unpriced_risks=unpriced_risks,
        budget_comparison=budget_comparison,
        rag_precedents=rag_precedents,
    )
