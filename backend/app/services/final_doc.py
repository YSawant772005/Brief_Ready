# ruff: noqa: E501
"""Final Requirements Document (FRD / Statement of Work) builder in JSON, Markdown & HTML."""

from __future__ import annotations

import html as html_lib
import re
from datetime import timedelta

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.tables import utcnow
from app.schemas.api import (
    ConfirmedItem,
    DocumentOpenItemView,
    DocumentRequirementView,
    DocumentSectionView,
    EstimateRequest,
    FinalDocumentRequest,
    FinalDocumentView,
    MarketEstimateView,
    ProjectDetail,
)
from app.schemas.enums import Category, Provenance, SpanRole
from app.services import brief, pricing

_SECTION_GROUPS: tuple[tuple[str, str, tuple[Category, ...]], ...] = (
    ("objectives", "1. Business Objectives & Target Audience", (Category.GOAL, Category.AUDIENCE)),
    (
        "functional_scope",
        "2. Confirmed Deliverables & Functional Requirements",
        (Category.DELIVERABLE, Category.FEATURE),
    ),
    (
        "design_and_quality",
        "3. Design, Content & Technical Requirements",
        (Category.DESIGN, Category.CONTENT, Category.QUALITY, Category.CONSTRAINT),
    ),
)

_TIMELINE_CATS = (Category.TIMELINE, Category.RESPONSIBILITY, Category.BUDGET)


def _slug(title: str) -> str:
    clean = re.sub(r"[^a-z0-9]+", "-", title.casefold()).strip("-")
    return (clean[:48] or "project").strip("-")


def _req_view(item: ConfirmedItem, include_quotes: bool) -> DocumentRequirementView:
    text = brief._confirmed_text(item)
    provenance_label: str | None = None
    if item.provenance == Provenance.USER_CONFIRMED:
        provenance_label = "Confirmed by you"
    elif item.provenance == Provenance.USER_ADDED:
        provenance_label = "Added by you"
    elif item.user_text:
        provenance_label = "Edited wording"

    quotes = (
        [e.quote.strip() for e in item.evidence if e.role != SpanRole.REPLACED and e.quote.strip()]
        if include_quotes
        else []
    )
    return DocumentRequirementView(
        id=item.id,
        text=text,
        provenance_label=provenance_label,
        quotes=quotes,
        confirmation_note=item.confirmation_note if include_quotes else None,
        done=item.done,
    )


def _build_markdown(doc: FinalDocumentView) -> str:
    lines: list[str] = []
    date_str = doc.generated_at.strftime("%d %b %Y")
    valid_until = (doc.generated_at + timedelta(days=doc.quote_validity_days)).strftime("%d %b %Y")

    lines.append(f"# Final Requirements Document — {doc.title}")
    lines.append("")
    lines.append(f"- **Document ID:** `{doc.document_id}`")
    lines.append(f"- **Project Type:** {doc.project_type_label}")
    lines.append(f"- **Prepared Date:** {date_str}")
    lines.append(
        f"- **Scope Readiness:** {doc.readiness_pct}% confirmed ({doc.confirmed_count} confirmed · {doc.open_count} open)"
    )
    if doc.studio_name or doc.freelancer_name:
        author = " · ".join(p for p in (doc.freelancer_name, doc.studio_name) if p)
        lines.append(
            f"- **Prepared By:** {author}"
            + (f" ({doc.contact_email})" if doc.contact_email else "")
        )
    if doc.client_name:
        lines.append(f"- **Prepared For:** {doc.client_name}")
    lines.append("")
    lines.append("---")
    lines.append("")
    lines.append("## Executive Summary")
    lines.append("")
    lines.append(doc.executive_summary)
    lines.append("")

    for section in doc.sections:
        lines.append(f"## {section.title}")
        lines.append("")
        if not section.items:
            lines.append("- *To be confirmed*")
        else:
            for req in section.items:
                suffix = f" *({req.provenance_label})*" if req.provenance_label else ""
                lines.append(f"- **{req.text}**{suffix}")
                if doc.include_quotes and req.quotes:
                    for q in req.quotes:
                        lines.append(f'  > Client quote: "{q}"')
                if doc.include_quotes and req.confirmation_note:
                    lines.append(f"  > Note: {req.confirmation_note}")
        lines.append("")

    if doc.exclusions:
        lines.append("## 4. Explicitly Out of Scope (Not Included)")
        lines.append("")
        for exc in doc.exclusions:
            lines.append(f"- ~~{exc.text}~~ *(Excluded from scope)*")
        lines.append("")

    lines.append("## 5. Timeline, Budget & Client Responsibilities")
    lines.append("")
    if doc.timeline_and_responsibilities:
        for item in doc.timeline_and_responsibilities:
            lines.append(f"- **{item.text}**")
            if doc.include_quotes and item.quotes:
                for q in item.quotes:
                    lines.append(f'  > Client quote: "{q}"')
    else:
        lines.append(
            "- *To be confirmed — timeline, budget, and asset ownership pending client reply.*"
        )
    lines.append("")

    if doc.include_open_items and doc.open_items:
        lines.append("## 6. Open Items & Pending Decisions (To Be Confirmed)")
        lines.append("")
        lines.append(
            "> These items are **not** included as fixed scope until explicitly confirmed in writing."
        )
        lines.append("")
        for item in doc.open_items:
            reason = f" — *{item.reason}*" if item.reason else ""
            lines.append(f"- **To be confirmed:** {item.statement}{reason}")
        lines.append("")

    if doc.include_pricing and doc.estimate is not None:
        est = doc.estimate
        quoted = doc.quoted_price if doc.quoted_price is not None else est.recommended_price
        lines.append("## 7. Commercial Quote & Payment Schedule")
        lines.append("")
        lines.append(
            f"- **Proposed Investment:** **{pricing.format_money(quoted, est.currency_symbol, est.currency)}** "
            f"*(Market range: {pricing.format_money(est.floor_price, est.currency_symbol, est.currency)} – "
            f"{pricing.format_money(est.ceiling_price, est.currency_symbol, est.currency)})*"
        )
        lines.append(
            f"- **Estimated Effort:** {est.total_hours_min}–{est.total_hours_max} hours "
            f"({est.estimated_weeks_min}–{est.estimated_weeks_max} weeks)"
        )
        lines.append(f"- **Payment Schedule:** {doc.payment_terms}")
        lines.append(f"- **Quote Valid Until:** {valid_until}")
        lines.append("")
        lines.append("| Scope Component | Est. Hours | Market Range |")
        lines.append("|---|---:|---:|")
        for li in est.line_items:
            hrs = f"{li.hours_min}–{li.hours_max}h" if li.hours_max > 0 else "Buffer"
            amt = (
                f"{pricing.format_money(li.amount_min, est.currency_symbol, est.currency)} – "
                f"{pricing.format_money(li.amount_max, est.currency_symbol, est.currency)}"
            )
            lines.append(f"| {li.label} | {hrs} | {amt} |")
        lines.append("")

    lines.append("## 8. Acceptance Criteria")
    lines.append("")
    if doc.acceptance_criteria:
        for ac in doc.acceptance_criteria:
            lines.append(f"- [ ] {ac.text}")
    else:
        lines.append("- [ ] *To be confirmed — final sign-off criteria agreed before launch.*")
    lines.append("")

    if doc.include_signoff:
        lines.append("## Approval & Sign-Off")
        lines.append("")
        lines.append(
            "By signing below, both parties confirm that the requirements listed under **Confirmed Scope** represent the agreed deliverables, and any **To be confirmed** items will be finalized prior to implementation."
        )
        lines.append("")
        lines.append("| Party | Name | Signature | Date |")
        lines.append("|---|---|---|---|")
        lines.append(
            f"| **Client** | {doc.client_name or '________________'} | ________________ | ____/____/______ |"
        )
        provider = doc.freelancer_name or doc.studio_name or "________________"
        lines.append(f"| **Service Provider** | {provider} | ________________ | {date_str} |")
        lines.append("")

    return "\n".join(lines).strip() + "\n"


def _esc(val: str) -> str:
    return html_lib.escape(val, quote=True)


def _build_html(doc: FinalDocumentView) -> str:
    date_str = doc.generated_at.strftime("%d %b %Y")
    valid_until = (doc.generated_at + timedelta(days=doc.quote_validity_days)).strftime("%d %b %Y")
    author_line = " · ".join(p for p in (doc.freelancer_name, doc.studio_name) if p)

    sections_html: list[str] = []
    for section in doc.sections:
        if not section.items:
            body = '<p class="tbc-box">To be confirmed — awaiting client confirmation.</p>'
        else:
            items_li: list[str] = []
            for req in section.items:
                meta = (
                    f'<span class="badge-green">{_esc(req.provenance_label)}</span>'
                    if req.provenance_label
                    else ""
                )
                quotes_html = ""
                if doc.include_quotes and (req.quotes or req.confirmation_note):
                    q_parts = [f'<div class="quote">“{_esc(q)}”</div>' for q in req.quotes]
                    if req.confirmation_note:
                        q_parts.append(
                            f'<div class="note">Note: {_esc(req.confirmation_note)}</div>'
                        )
                    quotes_html = "".join(q_parts)
                items_li.append(
                    f'<li class="req-item"><div class="req-head"><span>{_esc(req.text)}</span>{meta}</div>{quotes_html}</li>'
                )
            body = f'<ul class="req-list">{"".join(items_li)}</ul>'
        sections_html.append(
            f'<section class="doc-section"><h2>{_esc(section.title)}</h2>{body}</section>'
        )

    exclusions_html = ""
    if doc.exclusions:
        exc_items = "".join(
            f'<li class="exc-item"><strong>Excluded:</strong> {_esc(e.text)}</li>'
            for e in doc.exclusions
        )
        exclusions_html = (
            '<section class="doc-section">'
            "<h2>4. Explicitly Out of Scope (Not Included)</h2>"
            f'<ul class="exc-list">{exc_items}</ul>'
            "</section>"
        )

    if doc.timeline_and_responsibilities:
        tl_items = "".join(
            f'<li class="req-item"><div class="req-head"><span>{_esc(i.text)}</span></div>'
            + (
                "".join(f'<div class="quote">“{_esc(q)}”</div>' for q in i.quotes)
                if doc.include_quotes
                else ""
            )
            + "</li>"
            for i in doc.timeline_and_responsibilities
        )
        timeline_html = (
            '<section class="doc-section">'
            "<h2>5. Timeline, Budget &amp; Client Responsibilities</h2>"
            f'<ul class="req-list">{tl_items}</ul>'
            "</section>"
        )
    else:
        timeline_html = (
            '<section class="doc-section">'
            "<h2>5. Timeline, Budget &amp; Client Responsibilities</h2>"
            '<p class="tbc-box">To be confirmed — timeline, budget, and content responsibilities pending client confirmation.</p>'
            "</section>"
        )

    open_html = ""
    if doc.include_open_items and doc.open_items:
        o_items = "".join(
            f'<li class="open-item"><span class="badge-amber">To be confirmed</span> '
            f"<strong>{_esc(o.statement)}</strong>"
            + (f'<div class="open-why">{_esc(o.reason)}</div>' if o.reason else "")
            + "</li>"
            for o in doc.open_items
        )
        open_html = (
            '<section class="doc-section">'
            "<h2>6. Open Items &amp; Pending Decisions</h2>"
            '<p class="muted">Kept outside fixed scope until confirmed in writing.</p>'
            f'<ul class="open-list">{o_items}</ul>'
            "</section>"
        )

    pricing_html = ""
    if doc.include_pricing and doc.estimate is not None:
        est = doc.estimate
        quoted = doc.quoted_price if doc.quoted_price is not None else est.recommended_price
        rows_html = "".join(
            f"<tr><td><strong>{_esc(li.label)}</strong><div class='td-sub'>{_esc(li.note)}</div></td>"
            f"<td class='num'>{f'{li.hours_min}–{li.hours_max} hrs' if li.hours_max > 0 else 'Buffer'}</td>"
            f"<td class='num'>{_esc(pricing.format_money(li.amount_min, est.currency_symbol, est.currency))} – "
            f"{_esc(pricing.format_money(li.amount_max, est.currency_symbol, est.currency))}</td></tr>"
            for li in est.line_items
        )
        pricing_html = f"""
        <section class="doc-section">
          <h2>7. Commercial Quote &amp; Payment Schedule</h2>
          <div class="quote-banner">
            <div>
              <div class="qb-label">Proposed Project Investment</div>
              <div class="qb-price">{_esc(pricing.format_money(quoted, est.currency_symbol, est.currency))}</div>
              <div class="qb-sub">Market benchmark: {_esc(pricing.format_money(est.floor_price, est.currency_symbol, est.currency))} – {_esc(pricing.format_money(est.ceiling_price, est.currency_symbol, est.currency))} · {est.total_hours_min}–{est.total_hours_max} hrs ({est.estimated_weeks_min}–{est.estimated_weeks_max} weeks)</div>
            </div>
            <div class="qb-meta">
              <div><strong>Payment Terms:</strong> {_esc(doc.payment_terms)}</div>
              <div><strong>Valid Until:</strong> {_esc(valid_until)}</div>
            </div>
          </div>
          <table class="price-table">
            <thead><tr><th>Scope Component</th><th class="num">Est. Effort</th><th class="num">Market Value</th></tr></thead>
            <tbody>{rows_html}</tbody>
          </table>
        </section>
        """

    if doc.acceptance_criteria:
        ac_items = "".join(
            f'<li class="ac-item">☐ {_esc(a.text)}</li>' for a in doc.acceptance_criteria
        )
        acceptance_html = (
            '<section class="doc-section"><h2>8. Acceptance Criteria</h2>'
            f'<ul class="ac-list">{ac_items}</ul></section>'
        )
    else:
        acceptance_html = (
            '<section class="doc-section"><h2>8. Acceptance Criteria</h2>'
            '<p class="tbc-box">To be confirmed — final launch acceptance checks agreed prior to delivery.</p></section>'
        )

    signoff_html = ""
    if doc.include_signoff:
        provider = _esc(doc.freelancer_name or doc.studio_name or "Service Provider")
        client = _esc(doc.client_name or "Client Representative")
        signoff_html = f"""
        <section class="doc-section signoff">
          <h2>Approval &amp; Sign-Off</h2>
          <p class="muted">By signing below, both parties agree that the confirmed scope above reflects the deliverables for this engagement, and any items marked <strong>To be confirmed</strong> will be finalized before implementation.</p>
          <div class="sig-grid">
            <div class="sig-box">
              <div class="sig-role">Client Approval</div>
              <div class="sig-line"></div>
              <div class="sig-meta">{client} · Date: ____ / ____ / ______</div>
            </div>
            <div class="sig-box">
              <div class="sig-role">Service Provider</div>
              <div class="sig-line"></div>
              <div class="sig-meta">{provider} · Date: {_esc(date_str)}</div>
            </div>
          </div>
        </section>
        """

    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>Final Requirements Document — {_esc(doc.title)}</title>
<style>
  @page {{ size: A4; margin: 16mm; }}
  * {{ box-sizing: border-box; }}
  body {{
    margin: 0;
    padding: 32px 20px;
    background: #f8fafc;
    color: #0f172a;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
    line-height: 1.55;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }}
  .sheet {{
    max-width: 820px;
    margin: 0 auto;
    background: #ffffff;
    border: 1px solid #e2e8f0;
    border-radius: 16px;
    padding: 40px 44px;
    box-shadow: 0 18px 42px -24px rgba(15, 23, 42, 0.14);
  }}
  @media print {{
    body {{ background: #ffffff; padding: 0; }}
    .sheet {{ border: none; border-radius: 0; padding: 0; box-shadow: none; max-width: none; }}
  }}
  .masthead {{
    border-bottom: 2px solid #2563eb;
    padding-bottom: 20px;
    margin-bottom: 24px;
    display: flex;
    justify-content: space-between;
    gap: 16px;
    flex-wrap: wrap;
  }}
  .eyebrow {{
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: #2563eb;
  }}
  h1 {{
    margin: 6px 0 4px;
    font-size: 24px;
    line-height: 1.2;
    letter-spacing: -0.02em;
  }}
  .submeta {{ font-size: 12.5px; color: #64748b; }}
  .doc-meta {{
    text-align: right;
    font-size: 12px;
    color: #475569;
    line-height: 1.65;
  }}
  .summary-box {{
    background: #eff6ff;
    border: 1px solid #bfdbfe;
    border-left: 4px solid #2563eb;
    border-radius: 10px;
    padding: 14px 18px;
    margin-bottom: 24px;
  }}
  .summary-box .label {{
    font-size: 11px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: #1d4ed8;
    margin-bottom: 4px;
  }}
  .doc-section {{ margin-bottom: 24px; break-inside: avoid; }}
  h2 {{
    font-size: 15px;
    font-weight: 700;
    color: #0f172a;
    border-bottom: 1px solid #e2e8f0;
    padding-bottom: 6px;
    margin: 0 0 12px;
  }}
  .req-list, .exc-list, .open-list, .ac-list {{
    list-style: none;
    padding: 0;
    margin: 0;
    display: grid;
    gap: 8px;
  }}
  .req-item {{
    border: 1px solid #e2e8f0;
    border-left: 3px solid #10b981;
    border-radius: 8px;
    padding: 10px 13px;
    background: #ffffff;
  }}
  .req-head {{
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 10px;
    font-size: 13.5px;
    font-weight: 600;
  }}
  .quote {{
    margin-top: 4px;
    font-size: 12.5px;
    color: #475569;
    font-style: italic;
  }}
  .note {{ margin-top: 3px; font-size: 12px; color: #047857; }}
  .badge-green {{
    font-size: 10.5px;
    font-weight: 700;
    color: #047857;
    background: #ecfdf5;
    border: 1px solid #a7f3d0;
    padding: 1px 7px;
    border-radius: 999px;
    white-space: nowrap;
  }}
  .badge-amber {{
    display: inline-block;
    font-size: 10.5px;
    font-weight: 700;
    color: #92400e;
    background: #fef3c7;
    padding: 1px 7px;
    border-radius: 6px;
    margin-right: 6px;
  }}
  .tbc-box {{
    border: 1px dashed #fbbf24;
    background: #fffbeb;
    color: #92400e;
    border-radius: 8px;
    padding: 10px 13px;
    font-size: 13px;
    font-weight: 600;
    margin: 0;
  }}
  .exc-item {{
    border: 1px solid #fecdd3;
    border-left: 3px solid #e11d48;
    background: #fff1f2;
    color: #881337;
    border-radius: 8px;
    padding: 9px 13px;
    font-size: 13px;
  }}
  .open-item {{
    border: 1px solid #fde68a;
    background: #fffbeb;
    border-radius: 8px;
    padding: 9px 12px;
    font-size: 13px;
  }}
  .open-why {{ font-size: 12px; color: #64748b; margin-top: 3px; }}
  .muted {{ font-size: 12.5px; color: #64748b; margin: 0 0 10px; }}
  .quote-banner {{
    background: linear-gradient(135deg, #0f172a, #1e3a8a);
    color: #ffffff;
    border-radius: 12px;
    padding: 18px 20px;
    display: flex;
    justify-content: space-between;
    gap: 16px;
    flex-wrap: wrap;
    margin-bottom: 14px;
  }}
  .qb-label {{ font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; color: #93c5fd; font-weight: 700; }}
  .qb-price {{ font-size: 28px; font-weight: 800; letter-spacing: -0.02em; margin-top: 2px; }}
  .qb-sub {{ font-size: 12px; color: #cbd5e1; margin-top: 4px; }}
  .qb-meta {{ font-size: 12px; color: #e2e8f0; align-self: flex-end; line-height: 1.7; }}
  .price-table {{ width: 100%; border-collapse: collapse; font-size: 12.5px; }}
  .price-table th {{ text-align: left; font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; color: #64748b; border-bottom: 1px solid #cbd5e1; padding: 8px 6px; }}
  .price-table td {{ border-bottom: 1px solid #f1f5f9; padding: 9px 6px; vertical-align: top; }}
  .price-table .num {{ text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }}
  .td-sub {{ font-size: 11.5px; color: #64748b; margin-top: 2px; }}
  .ac-item {{ font-size: 13px; padding: 6px 0; border-bottom: 1px solid #f1f5f9; }}
  .sig-grid {{ display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-top: 14px; }}
  .sig-box {{ border: 1px solid #e2e8f0; border-radius: 10px; padding: 14px 16px; }}
  .sig-role {{ font-size: 11px; font-weight: 700; text-transform: uppercase; color: #64748b; }}
  .sig-line {{ border-bottom: 1px solid #94a3b8; height: 34px; margin: 8px 0; }}
  .sig-meta {{ font-size: 12px; color: #475569; }}
</style>
</head>
<body>
  <article class="sheet">
    <header class="masthead">
      <div>
        <div class="eyebrow">Final Requirements Document · {_esc(doc.project_type_label)}</div>
        <h1>{_esc(doc.title)}</h1>
        <div class="submeta">
          {f"Prepared by {_esc(author_line)}" if author_line else "Prepared with BriefReady · Evidence-Locked Scope"}
          {f" · For {_esc(doc.client_name)}" if doc.client_name else ""}
        </div>
      </div>
      <div class="doc-meta">
        <div><strong>Ref:</strong> {_esc(doc.document_id)}</div>
        <div><strong>Date:</strong> {_esc(date_str)}</div>
        <div><strong>Readiness:</strong> {doc.readiness_pct}% confirmed</div>
      </div>
    </header>

    <div class="summary-box">
      <div class="label">Executive Summary</div>
      <div>{_esc(doc.executive_summary)}</div>
    </div>

    {"".join(sections_html)}
    {exclusions_html}
    {timeline_html}
    {open_html}
    {pricing_html}
    {acceptance_html}
    {signoff_html}
  </article>
</body>
</html>"""


async def build_final_document(
    session: AsyncSession,
    workspace_id: str,
    detail: ProjectDetail,
    body: FinalDocumentRequest | None = None,
) -> FinalDocumentView:
    """Assemble the complete Final Requirements Document (JSON + Markdown + Branded HTML)."""
    req = body or FinalDocumentRequest()
    profile = await pricing.get_workspace_profile(session, workspace_id)

    included = [i for i in detail.confirmed if not i.dismissed and not i.is_exclusion]
    excluded = [i for i in detail.confirmed if not i.dismissed and i.is_exclusion]
    active_unclear = [i for i in detail.unclear if not i.dismissed]
    active_missing = [
        m
        for m in detail.missing
        if not m.dismissed and m.importance >= brief.MIN_MISSING_IMPORTANCE
    ]
    conflict_item_ids = {c.item_id for c in detail.conflicts}

    sections: list[DocumentSectionView] = []
    for sec_id, title, cats in _SECTION_GROUPS:
        items = [_req_view(i, req.include_quotes) for i in included if i.category in cats]
        sections.append(DocumentSectionView(id=sec_id, title=title, items=items))

    exclusions = [_req_view(i, req.include_quotes) for i in excluded]
    timeline_items = [
        _req_view(i, req.include_quotes) for i in included if i.category in _TIMELINE_CATS
    ]
    acceptance_items = [
        _req_view(i, req.include_quotes) for i in included if i.category == Category.ACCEPTANCE
    ]

    open_items: list[DocumentOpenItemView] = []
    for u in active_unclear:
        open_items.append(
            DocumentOpenItemView(
                id=u.id,
                kind="conflict" if u.id in conflict_item_ids else "unclear",
                statement=u.user_text or u.statement,
                reason=u.reason_text,
            )
        )
    for m in sorted(active_missing, key=lambda x: -x.importance):
        open_items.append(
            DocumentOpenItemView(
                id=m.id,
                kind="missing",
                statement=m.user_text or m.statement,
                reason=m.why,
            )
        )

    deliverables = [
        i for i in included if i.category in (Category.GOAL, Category.DELIVERABLE, Category.FEATURE)
    ]
    if deliverables:
        summary_parts = [brief._confirmed_text(d) for d in deliverables[:3]]
        executive_summary = " ".join(summary_parts)
    else:
        executive_summary = (
            f"To be confirmed — scope for this {detail.project_type.label.lower()} is currently "
            f"in discovery with {len(open_items)} open decisions awaiting client confirmation."
        )

    estimate: MarketEstimateView | None = None
    if req.include_pricing:
        estimate = await pricing.compute_estimate(
            session,
            workspace_id,
            detail,
            EstimateRequest(
                region=req.region,
                tier=req.tier,
                hourly_rate_override=req.hourly_rate_override,
                include_rush=req.include_rush,
            ),
        )

    now = utcnow()
    total = max(1, len(included) + len(open_items))
    readiness_pct = int(round((len(included) / total) * 100))
    doc_id = f"BR-{now.strftime('%Y')}-{detail.id[:6].upper()}"
    quoted_price = (
        req.custom_price_override
        if req.custom_price_override is not None
        else (estimate.recommended_price if estimate else None)
    )

    doc = FinalDocumentView(
        project_id=detail.id,
        document_id=doc_id,
        generated_at=now,
        title=detail.title,
        project_type_label=detail.project_type.label,
        readiness_pct=readiness_pct,
        confirmed_count=len(included),
        open_count=len(open_items),
        freelancer_name=(
            req.freelancer_name if req.freelancer_name is not None else profile.freelancer_name
        ).strip(),
        studio_name=(
            req.studio_name if req.studio_name is not None else profile.studio_name
        ).strip(),
        contact_email=(
            req.contact_email if req.contact_email is not None else profile.contact_email
        ).strip(),
        client_name=(req.client_name or "").strip(),
        payment_terms=(req.payment_terms or profile.payment_terms).strip(),
        quote_validity_days=req.quote_validity_days or profile.quote_validity_days,
        include_pricing=req.include_pricing,
        include_quotes=req.include_quotes,
        include_open_items=req.include_open_items,
        include_signoff=req.include_signoff,
        quoted_price=quoted_price,
        executive_summary=executive_summary,
        sections=sections,
        exclusions=exclusions,
        timeline_and_responsibilities=timeline_items,
        acceptance_criteria=acceptance_items,
        open_items=open_items,
        questions=[q.user_text or q.text for q in detail.questions if q.included],
        estimate=estimate,
        markdown="",
        html="",
        filename_base=f"{_slug(detail.title)}-requirements",
    )
    doc.markdown = _build_markdown(doc)
    doc.html = _build_html(doc)
    return doc
