import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  CheckCircle2,
  Copy,
  Download,
  FileCode2,
  FileText,
  Printer,
  Save,
  SlidersHorizontal,
} from 'lucide-react'
import { useState } from 'react'
import { api } from '../../api/client'
import { errorMessage } from '../../api/errors'
import type { ExperienceTier, MarketRegion, ProjectDetail } from '../../api/types'
import { useAnnounce, useCopy } from '../../components/toastContext'
import { downloadFile } from '../../lib/clipboard'
import { formatMoney } from '../../lib/money'

export interface InitialDocumentOptions {
  includePricing?: boolean
  region?: MarketRegion | null
  tier?: ExperienceTier | null
  hourlyRateOverride?: number | null
  includeRush?: boolean | null
  recommendedPrice?: number | null
}

export function FinalDocumentStudio({
  project,
  initial,
}: {
  project: ProjectDetail
  initial?: InitialDocumentOptions
}) {
  const queryClient = useQueryClient()
  const copy = useCopy()
  const announce = useAnnounce()

  const profileQuery = useQuery({
    queryKey: ['workspace-profile'],
    queryFn: api.getWorkspaceProfile,
  })

  const [freelancerDraft, setFreelancerName] = useState<string | null>(null)
  const [studioDraft, setStudioName] = useState<string | null>(null)
  const [emailDraft, setContactEmail] = useState<string | null>(null)
  const [clientName, setClientName] = useState('')
  const [paymentDraft, setPaymentTerms] = useState<string | null>(null)
  const [validityDraft, setQuoteValidityDays] = useState<number | null>(null)

  const freelancerName = freelancerDraft ?? profileQuery.data?.freelancer_name ?? ''
  const studioName = studioDraft ?? profileQuery.data?.studio_name ?? ''
  const contactEmail = emailDraft ?? profileQuery.data?.contact_email ?? ''
  const paymentTerms =
    paymentDraft ??
    profileQuery.data?.payment_terms ??
    '40% upfront, 30% midpoint review, 30% on launch'
  const quoteValidityDays = validityDraft ?? profileQuery.data?.quote_validity_days ?? 14

  const [includePricing, setIncludePricing] = useState(initial?.includePricing ?? false)
  const [includeQuotes, setIncludeQuotes] = useState(true)
  const [includeOpenItems, setIncludeOpenItems] = useState(true)
  const [includeSignoff, setIncludeSignoff] = useState(true)
  const [customPriceInput, setCustomPriceInput] = useState(
    initial?.recommendedPrice ? String(initial.recommendedPrice) : '',
  )

  const parsedOverride = customPriceInput.trim() ? Number(customPriceInput.trim()) : null
  const customPriceOverride =
    parsedOverride !== null && Number.isFinite(parsedOverride) && parsedOverride >= 0
      ? Math.round(parsedOverride)
      : null

  const docQuery = useQuery({
    queryKey: [
      'final-doc',
      project.id,
      includePricing,
      includeQuotes,
      includeOpenItems,
      includeSignoff,
      freelancerName,
      studioName,
      contactEmail,
      clientName,
      paymentTerms,
      quoteValidityDays,
      customPriceOverride,
      initial?.region ?? null,
      initial?.tier ?? null,
      initial?.hourlyRateOverride ?? null,
      initial?.includeRush ?? null,
    ],
    queryFn: () =>
      api.generateFinalDocument(project.id, {
        include_pricing: includePricing,
        include_quotes: includeQuotes,
        include_open_items: includeOpenItems,
        include_signoff: includeSignoff,
        freelancer_name: freelancerName,
        studio_name: studioName,
        contact_email: contactEmail,
        client_name: clientName,
        payment_terms: paymentTerms,
        quote_validity_days: quoteValidityDays,
        custom_price_override: includePricing ? customPriceOverride : null,
        region: initial?.region ?? null,
        tier: initial?.tier ?? null,
        hourly_rate_override: initial?.hourlyRateOverride ?? null,
        include_rush: initial?.includeRush ?? null,
      }),
    placeholderData: (prev) => prev,
  })

  const saveProfile = useMutation({
    mutationFn: () =>
      api.updateWorkspaceProfile({
        freelancer_name: freelancerName,
        studio_name: studioName,
        contact_email: contactEmail,
        payment_terms: paymentTerms,
        quote_validity_days: quoteValidityDays,
      }),
    onSuccess: (next) => {
      queryClient.setQueryData(['workspace-profile'], next)
      announce('Branding & default terms saved for future documents')
    },
    onError: (err) => announce(`Not saved. ${errorMessage(err)}`),
  })

  const doc = docQuery.data

  function printToPdf() {
    if (!doc) return
    const iframe = document.createElement('iframe')
    iframe.style.position = 'fixed'
    iframe.style.right = '0'
    iframe.style.bottom = '0'
    iframe.style.width = '0'
    iframe.style.height = '0'
    iframe.style.border = '0'
    iframe.setAttribute('aria-hidden', 'true')
    document.body.appendChild(iframe)
    const frameDoc = iframe.contentDocument ?? iframe.contentWindow?.document
    if (!frameDoc) {
      document.body.removeChild(iframe)
      return
    }
    frameDoc.open()
    frameDoc.write(doc.html)
    frameDoc.close()
    setTimeout(() => {
      iframe.contentWindow?.focus()
      iframe.contentWindow?.print()
      setTimeout(() => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe)
      }, 1500)
    }, 150)
  }

  return (
    <div className="stagger-grid grid items-start gap-6 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
      {/* LEFT RAIL: DOCUMENT BUILDER CONTROLS */}
      <aside className="animate-card-enter space-y-5 rounded-2xl border border-slate-200/85 bg-white/95 p-5 shadow-2xs lg:sticky lg:top-20">
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <h3 className="flex items-center gap-2 text-[14.5px] font-bold text-slate-950">
            <SlidersHorizontal size={15} className="text-blue-600" aria-hidden />
            Document settings
          </h3>
          <button
            type="button"
            disabled={saveProfile.isPending}
            onClick={() => saveProfile.mutate()}
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1 text-[11.5px] font-bold text-blue-700 transition-colors hover:bg-blue-100 disabled:opacity-50"
          >
            <Save size={12} aria-hidden />
            Save defaults
          </button>
        </div>

        {/* Section Toggles */}
        <div className="space-y-2.5">
          <p className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
            Included sections
          </p>
          {[
            {
              label: 'Include Market Quote & Terms',
              checked: includePricing,
              onChange: setIncludePricing,
            },
            {
              label: 'Show Exact Client Quotes',
              checked: includeQuotes,
              onChange: setIncludeQuotes,
            },
            {
              label: 'Include Open TBDs Guardrail',
              checked: includeOpenItems,
              onChange: setIncludeOpenItems,
            },
            {
              label: 'Include Approval Sign-Off Block',
              checked: includeSignoff,
              onChange: setIncludeSignoff,
            },
          ].map((toggle) => (
            <label
              key={toggle.label}
              className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/60 px-3 py-2 text-[12.5px] font-semibold text-slate-700 transition-colors hover:border-blue-300/80 hover:bg-white"
            >
              <span>{toggle.label}</span>
              <input
                type="checkbox"
                checked={toggle.checked}
                onChange={(e) => toggle.onChange(e.target.checked)}
                className="h-4 w-4 accent-blue-600"
              />
            </label>
          ))}
        </div>

        {/* Commercial Override (when pricing enabled) */}
        {includePricing && (
          <div className="space-y-2.5 rounded-xl border border-blue-200/80 bg-blue-50/40 p-3.5">
            <p className="text-[11px] font-bold tracking-wider text-blue-700 uppercase">
              Quote details
            </p>
            <label className="block text-[12px] font-semibold text-slate-700">
              Final quote amount ({doc?.estimate?.currency_symbol ?? '₹'})
              <input
                type="number"
                min={0}
                value={customPriceInput}
                onChange={(e) => setCustomPriceInput(e.target.value)}
                placeholder={doc?.estimate ? String(doc.estimate.recommended_price) : 'Auto'}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[13px] font-semibold text-slate-900 tabular-nums focus:border-blue-500 focus:outline-none"
              />
            </label>
            <label className="block text-[12px] font-semibold text-slate-700">
              Payment schedule
              <input
                type="text"
                value={paymentTerms}
                onChange={(e) => setPaymentTerms(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[12.5px] text-slate-900 focus:border-blue-500 focus:outline-none"
              />
            </label>
            <label className="block text-[12px] font-semibold text-slate-700">
              Valid for (days)
              <input
                type="number"
                min={1}
                max={180}
                value={quoteValidityDays}
                onChange={(e) => setQuoteValidityDays(Math.max(1, Number(e.target.value) || 14))}
                className="mt-1 w-24 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[12.5px] text-slate-900 tabular-nums focus:border-blue-500 focus:outline-none"
              />
            </label>
          </div>
        )}

        {/* Parties & Branding */}
        <div className="space-y-2.5 border-t border-slate-100 pt-4">
          <p className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
            Prepared by / for
          </p>
          <input
            type="text"
            placeholder="Your name (e.g. Sohan)"
            value={freelancerName}
            onChange={(e) => setFreelancerName(e.target.value)}
            aria-label="Your name"
            className="w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-[12.5px] text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
          />
          <input
            type="text"
            placeholder="Studio / Agency name"
            value={studioName}
            onChange={(e) => setStudioName(e.target.value)}
            aria-label="Studio name"
            className="w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-[12.5px] text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
          />
          <input
            type="email"
            placeholder="Contact email"
            value={contactEmail}
            onChange={(e) => setContactEmail(e.target.value)}
            aria-label="Contact email"
            className="w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-[12.5px] text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
          />
          <input
            type="text"
            placeholder="Client name / company"
            value={clientName}
            onChange={(e) => setClientName(e.target.value)}
            aria-label="Client name"
            className="w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-[12.5px] text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
          />
        </div>
      </aside>

      {/* RIGHT: LIVE CLIENT-READY A4 DOCUMENT SHEET */}
      <div className="space-y-4">
        {/* Export Action Bar */}
        <div className="animate-card-enter flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/85 bg-white/95 px-5 py-3 shadow-2xs">
          <div className="flex items-center gap-2 text-[13px] font-semibold text-slate-600">
            <CheckCircle2 size={15} className="text-emerald-600" aria-hidden />
            <span>
              {doc ? `${doc.document_id} · ${doc.readiness_pct}% scope confirmed` : 'Preparing document…'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!doc}
              onClick={printToPdf}
              className="btn-primary py-1.5 px-3.5 text-[13px]"
            >
              <Printer size={14} aria-hidden />
              Print / Save PDF
            </button>
            <button
              type="button"
              disabled={!doc}
              onClick={() => doc && downloadFile(`${doc.filename_base}.html`, doc.html)}
              className="btn-secondary py-1.5 px-3 text-[12.5px]"
            >
              <FileCode2 size={14} aria-hidden />
              HTML
            </button>
            <button
              type="button"
              disabled={!doc}
              onClick={() => doc && downloadFile(`${doc.filename_base}.md`, doc.markdown)}
              className="btn-secondary py-1.5 px-3 text-[12.5px]"
            >
              <Download size={14} aria-hidden />
              Markdown
            </button>
            <button
              type="button"
              disabled={!doc}
              onClick={() => doc && void copy('Final document', async () => doc.markdown)}
              className="btn-secondary py-1.5 px-3 text-[12.5px]"
            >
              <Copy size={14} aria-hidden />
              Copy
            </button>
          </div>
        </div>

        {/* Rendered A4 Paper Sheet Preview */}
        {docQuery.isPending && !doc ? (
          <div className="h-[520px] animate-pulse rounded-2xl border border-slate-200/80 bg-white/90" />
        ) : doc ? (
          <article
            aria-label="Final Requirements Document"
            className="animate-card-enter rounded-2xl border border-slate-200/90 bg-white p-7 shadow-[0_20px_50px_-28px_rgba(15,23,42,0.18)] sm:p-10"
          >
            {/* Document Masthead */}
            <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-blue-600 pb-5">
              <div>
                <p className="text-[11px] font-bold tracking-widest text-blue-600 uppercase">
                  Final Requirements Document · {doc.project_type_label}
                </p>
                <h2 className="mt-1.5 text-[24px] leading-tight font-extrabold tracking-tight text-slate-950">
                  {doc.title}
                </h2>
                <p className="mt-1 text-[13px] text-slate-500">
                  {[doc.freelancer_name, doc.studio_name].filter(Boolean).join(' · ') ||
                    'Prepared with BriefReady · Evidence-Locked Scope'}
                  {doc.client_name ? ` · For ${doc.client_name}` : ''}
                </p>
              </div>
              <div className="text-right text-[12px] leading-relaxed text-slate-500 tabular-nums">
                <div>
                  <strong className="text-slate-800">Ref:</strong> {doc.document_id}
                </div>
                <div>
                  <strong className="text-slate-800">Readiness:</strong> {doc.readiness_pct}%
                  confirmed
                </div>
                <div>
                  <strong className="text-slate-800">Scope:</strong> {doc.confirmed_count} locked ·{' '}
                  {doc.open_count} open
                </div>
              </div>
            </header>

            {/* Executive Summary */}
            <div className="mt-6 rounded-xl border border-blue-200/80 border-l-4 border-l-blue-600 bg-blue-50/55 px-4 py-3.5">
              <p className="text-[11px] font-bold tracking-wider text-blue-700 uppercase">
                Executive summary
              </p>
              <p className="mt-1 text-[14.5px] leading-relaxed font-medium text-slate-900">
                {doc.executive_summary}
              </p>
            </div>

            {/* Grouped Requirement Sections */}
            <div className="mt-7 space-y-6">
              {doc.sections.map((section) => (
                <section key={section.id}>
                  <h3 className="border-b border-slate-200 pb-1.5 text-[15px] font-bold text-slate-950">
                    {section.title}
                  </h3>
                  {section.items.length > 0 ? (
                    <ul className="mt-3 space-y-2.5">
                      {section.items.map((req) => (
                        <li
                          key={req.id}
                          className="rounded-xl border border-slate-200/85 border-l-[3px] border-l-emerald-500 bg-white px-4 py-3"
                        >
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <span className="text-[14px] font-semibold text-slate-900">
                              {req.text}
                            </span>
                            {req.provenance_label && (
                              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                                {req.provenance_label}
                              </span>
                            )}
                          </div>
                          {doc.include_quotes &&
                            req.quotes.map((q, i) => (
                              <p
                                key={i}
                                className="mt-1 font-serif text-[13px] text-slate-500 italic"
                              >
                                &ldquo;{q}&rdquo;
                              </p>
                            ))}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-3 rounded-xl border border-dashed border-amber-300 bg-amber-50/50 px-4 py-2.5 text-[13px] font-semibold text-amber-800">
                      To be confirmed — awaiting client confirmation.
                    </p>
                  )}
                </section>
              ))}

              {/* Exclusions */}
              {doc.exclusions.length > 0 && (
                <section>
                  <h3 className="border-b border-slate-200 pb-1.5 text-[15px] font-bold text-slate-950">
                    4. Explicitly Out of Scope (Not Included)
                  </h3>
                  <ul className="mt-3 space-y-2">
                    {doc.exclusions.map((exc) => (
                      <li
                        key={exc.id}
                        className="rounded-xl border border-rose-200 border-l-[3px] border-l-rose-500 bg-rose-50/50 px-4 py-2.5 text-[13.5px] text-rose-900"
                      >
                        <strong>Excluded:</strong> {exc.text}
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {/* Timeline & Responsibilities */}
              <section>
                <h3 className="border-b border-slate-200 pb-1.5 text-[15px] font-bold text-slate-950">
                  5. Timeline, Budget &amp; Client Responsibilities
                </h3>
                {doc.timeline_and_responsibilities.length > 0 ? (
                  <ul className="mt-3 space-y-2">
                    {doc.timeline_and_responsibilities.map((item) => (
                      <li
                        key={item.id}
                        className="rounded-xl border border-slate-200/85 border-l-[3px] border-l-emerald-500 px-4 py-2.5 text-[13.5px] font-medium text-slate-900"
                      >
                        {item.text}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-3 rounded-xl border border-dashed border-amber-300 bg-amber-50/50 px-4 py-2.5 text-[13px] font-semibold text-amber-800">
                    To be confirmed — timeline, budget, and asset ownership pending client reply.
                  </p>
                )}
              </section>

              {/* Open Items */}
              {doc.include_open_items && doc.open_items.length > 0 && (
                <section>
                  <h3 className="border-b border-slate-200 pb-1.5 text-[15px] font-bold text-slate-950">
                    6. Open Items &amp; Pending Decisions
                  </h3>
                  <p className="mt-1.5 text-[12.5px] text-slate-500">
                    Kept outside fixed scope until explicitly confirmed in writing.
                  </p>
                  <ul className="mt-3 grid gap-2.5 sm:grid-cols-2">
                    {doc.open_items.map((item) => (
                      <li
                        key={item.id}
                        className="rounded-xl border border-amber-200/80 bg-amber-50/45 px-3.5 py-2.5 text-[13px]"
                      >
                        <span className="mr-1.5 inline-block rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                          To be confirmed
                        </span>
                        <strong className="text-slate-900">{item.statement}</strong>
                        {item.reason && (
                          <p className="mt-1 text-[12px] text-slate-500">{item.reason}</p>
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {/* Commercial Quote (Optional Toggle) */}
              {doc.include_pricing && doc.estimate && (
                <section>
                  <h3 className="border-b border-slate-200 pb-1.5 text-[15px] font-bold text-slate-950">
                    7. Commercial Quote &amp; Payment Schedule
                  </h3>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-gradient-to-r from-slate-950 to-blue-950 p-5 text-white">
                    <div>
                      <p className="text-[11px] font-bold tracking-wider text-blue-300 uppercase">
                        Proposed Investment
                      </p>
                      <p className="mt-1 text-[28px] font-extrabold tabular-nums">
                        {formatMoney(
                          doc.quoted_price ?? doc.estimate.recommended_price,
                          doc.estimate.currency_symbol,
                          doc.estimate.currency,
                        )}
                      </p>
                      <p className="mt-0.5 text-[12px] text-slate-300 tabular-nums">
                        {doc.estimate.total_hours_min}–{doc.estimate.total_hours_max} hrs ·{' '}
                        {doc.estimate.estimated_weeks_min}–{doc.estimate.estimated_weeks_max} weeks
                      </p>
                    </div>
                    <div className="text-[12.5px] leading-relaxed text-slate-200">
                      <div>
                        <strong className="text-white">Payment Terms:</strong> {doc.payment_terms}
                      </div>
                      <div>
                        <strong className="text-white">Quote Valid:</strong> {doc.quote_validity_days}{' '}
                        days
                      </div>
                    </div>
                  </div>
                </section>
              )}

              {/* Acceptance Criteria */}
              <section>
                <h3 className="border-b border-slate-200 pb-1.5 text-[15px] font-bold text-slate-950">
                  8. Acceptance Criteria
                </h3>
                {doc.acceptance_criteria.length > 0 ? (
                  <ul className="mt-3 space-y-1.5 text-[13.5px] text-slate-700">
                    {doc.acceptance_criteria.map((ac) => (
                      <li key={ac.id} className="flex items-center gap-2">
                        <FileText size={13.5} className="text-blue-600" aria-hidden />
                        {ac.text}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-3 rounded-xl border border-dashed border-amber-300 bg-amber-50/50 px-4 py-2.5 text-[13px] font-semibold text-amber-800">
                    To be confirmed — final launch acceptance criteria agreed before delivery.
                  </p>
                )}
              </section>

              {/* Sign-Off Block */}
              {doc.include_signoff && (
                <section className="pt-2">
                  <h3 className="border-b border-slate-200 pb-1.5 text-[15px] font-bold text-slate-950">
                    Approval &amp; Sign-Off
                  </h3>
                  <div className="mt-3 grid gap-4 sm:grid-cols-2">
                    <div className="rounded-xl border border-slate-200 p-4">
                      <p className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                        Client Approval
                      </p>
                      <div className="my-5 border-b border-slate-300" />
                      <p className="text-[12px] text-slate-500">
                        {doc.client_name || 'Client Representative'} · Date: ____ / ____ / ______
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 p-4">
                      <p className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                        Service Provider
                      </p>
                      <div className="my-5 border-b border-slate-300" />
                      <p className="text-[12px] text-slate-500">
                        {doc.freelancer_name || doc.studio_name || 'Service Provider'}
                      </p>
                    </div>
                  </div>
                </section>
              )}
            </div>
          </article>
        ) : null}
      </div>
    </div>
  )
}
