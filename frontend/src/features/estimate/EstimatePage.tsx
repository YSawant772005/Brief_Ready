import { useQuery } from '@tanstack/react-query'
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  Copy,
  Flame,
  Gauge,
  IndianRupee,
  Layers,
  ShieldAlert,
  Sparkles,
  TrendingUp,
} from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { api } from '../../api/client'
import { useProject } from '../../api/queries'
import type {
  ExperienceTier,
  MarketEstimateView,
  MarketRegion,
  ProjectDetail,
} from '../../api/types'
import { useCopy } from '../../components/toastContext'
import { formatMoney } from '../../lib/money'

const REGIONS: { id: MarketRegion; label: string; badge: string }[] = [
  { id: 'india', label: 'India', badge: '₹ INR' },
  { id: 'global', label: 'Global', badge: '$ USD' },
  { id: 'us', label: 'US', badge: '$ USD' },
  { id: 'uk', label: 'UK', badge: '£ GBP' },
  { id: 'eu', label: 'Europe', badge: '€ EUR' },
]

const TIERS: { id: ExperienceTier; label: string }[] = [
  { id: 'junior', label: 'Junior' },
  { id: 'mid', label: 'Mid-Level' },
  { id: 'senior', label: 'Senior' },
  { id: 'agency', label: 'Agency' },
]

export function EstimatePage() {
  const { id = '' } = useParams()
  const { data } = useProject(id)
  return data ? <MarketEstimateStudio project={data} /> : null
}

export function MarketEstimateStudio({ project }: { project: ProjectDetail }) {
  const navigate = useNavigate()
  const copy = useCopy()

  const [region, setRegion] = useState<MarketRegion | null>(null)
  const [tier, setTier] = useState<ExperienceTier | null>(null)
  const [customRateInput, setCustomRateInput] = useState('')
  const [includeRush, setIncludeRush] = useState<boolean | null>(null)

  const parsedRate = customRateInput.trim() ? Number(customRateInput.trim()) : null
  const validRate =
    parsedRate !== null && Number.isFinite(parsedRate) && parsedRate >= 10 ? Math.round(parsedRate) : null

  const query = useQuery({
    queryKey: ['estimate', project.id, region, tier, validRate, includeRush],
    queryFn: () =>
      api.estimateProject(project.id, {
        region,
        tier,
        hourly_rate_override: validRate,
        include_rush: includeRush,
      }),
    placeholderData: (prev) => prev,
  })

  const est = query.data

  function openInFinalDoc(current: MarketEstimateView) {
    void navigate(`/p/${project.id}/brief`, {
      state: {
        tab: 'document',
        includePricing: true,
        region: current.region,
        tier: current.tier,
        hourlyRateOverride: validRate,
        includeRush: current.rush_applied,
        recommendedPrice: current.recommended_price,
      },
    })
  }

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-5 sm:px-6">
      {/* TOP PRICING CONTROLS BAR */}
      <section className="animate-card-enter mb-5 rounded-2xl border border-slate-200/85 bg-white/95 p-4 shadow-2xs backdrop-blur-md">
        <div className="flex flex-wrap items-center justify-between gap-4">
          {/* Region Selector */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11.5px] font-bold tracking-wider text-slate-400 uppercase">
              Market
            </span>
            <div
              className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-slate-100/90 p-1"
              role="group"
              aria-label="Market region"
            >
              {REGIONS.map((r) => {
                const active = (region ?? est?.region ?? 'india') === r.id
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => {
                      setRegion(r.id)
                      setCustomRateInput('')
                    }}
                    className={`cursor-pointer rounded-lg px-2.5 py-1 text-[12px] font-semibold transition-all ${
                      active
                        ? 'bg-blue-600 text-white shadow-2xs'
                        : 'text-slate-600 hover:bg-white hover:text-slate-950'
                    }`}
                  >
                    {r.label}{' '}
                    <span className={active ? 'text-blue-100' : 'text-slate-400'}>{r.badge}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Experience Tier Selector */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11.5px] font-bold tracking-wider text-slate-400 uppercase">
              Experience
            </span>
            <div
              className="inline-flex items-center gap-1 rounded-xl bg-slate-100/90 p-1"
              role="group"
              aria-label="Experience tier"
            >
              {TIERS.map((t) => {
                const active = (tier ?? est?.tier ?? 'mid') === t.id
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setTier(t.id)
                      setCustomRateInput('')
                    }}
                    className={`cursor-pointer rounded-lg px-2.5 py-1 text-[12px] font-semibold transition-all ${
                      active
                        ? 'bg-white text-slate-950 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-950'
                    }`}
                  >
                    {t.label}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Custom Hourly Rate + Rush Switch */}
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-1.5 text-[12px] font-semibold text-slate-600">
              <span>Rate/hr</span>
              <div className="relative">
                <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-[12px] font-bold text-slate-400">
                  {est?.currency_symbol ?? '₹'}
                </span>
                <input
                  type="number"
                  min={10}
                  max={500000}
                  placeholder={est ? String(est.hourly_rate) : '1400'}
                  value={customRateInput}
                  onChange={(e) => setCustomRateInput(e.target.value)}
                  aria-label="Custom hourly rate"
                  className="w-24 rounded-lg border border-slate-200 bg-slate-50/70 py-1 pr-2 pl-6 text-[12.5px] font-semibold text-slate-900 tabular-nums focus:border-blue-500 focus:bg-white focus:outline-none"
                />
              </div>
            </label>

            <button
              type="button"
              role="switch"
              aria-checked={est?.rush_applied ?? false}
              onClick={() => setIncludeRush(!(est?.rush_applied ?? false))}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[12px] font-semibold transition-all ${
                est?.rush_applied
                  ? 'border-amber-300 bg-amber-50 text-amber-800 shadow-2xs'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
              }`}
            >
              <Flame size={13} aria-hidden />
              Rush +25%
            </button>
          </div>
        </div>
      </section>

      {query.isPending && !est ? (
        <div className="h-64 animate-pulse rounded-2xl border border-slate-200/80 bg-white/80" />
      ) : query.isError && !est ? (
        <div className="card p-6 text-center text-slate-600">
          Couldn&apos;t calculate the market valuation right now.
        </div>
      ) : est ? (
        <div className="space-y-6">
          {/* HERO MARKET VALUATION SPOTLIGHT */}
          <section
            aria-labelledby="valuation-title"
            className="animate-card-enter overflow-hidden rounded-3xl border border-slate-200/85 bg-white/95 shadow-[0_22px_54px_-24px_rgba(37,99,235,0.2)] backdrop-blur-md"
          >
            <div className="grid gap-6 bg-gradient-to-br from-slate-950 via-blue-950 to-indigo-950 p-6 text-white sm:p-7 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)]">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-400/30 bg-blue-500/15 px-3 py-0.5 text-[11.5px] font-bold text-blue-200">
                    <TrendingUp size={12.5} aria-hidden />
                    Freelancer Market Value · $0 Instant Benchmark
                  </span>
                  <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-slate-200">
                    {est.region_label} · {est.tier_label} ·{' '}
                    {formatMoney(est.hourly_rate, est.currency_symbol, est.currency)}/hr
                  </span>
                </div>

                <h2
                  id="valuation-title"
                  className="mt-4 text-[13px] font-semibold tracking-wider text-blue-200 uppercase"
                >
                  Recommended ask for this project
                </h2>
                <div className="mt-1 flex flex-wrap items-baseline gap-3">
                  <span className="text-[40px] leading-none font-extrabold tracking-tight text-white tabular-nums sm:text-[48px]">
                    {formatMoney(est.recommended_price, est.currency_symbol, est.currency)}
                  </span>
                  <span className="text-[14px] font-medium text-blue-200/90 tabular-nums">
                    Range: {formatMoney(est.floor_price, est.currency_symbol, est.currency)} –{' '}
                    {formatMoney(est.ceiling_price, est.currency_symbol, est.currency)}
                  </span>
                </div>

                {/* 3-Point Price Spectrum Bar */}
                <div className="mt-5 grid gap-3 sm:grid-cols-3">
                  <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
                    <span className="text-[11px] font-semibold tracking-wide text-slate-300 uppercase">
                      Safe Floor
                    </span>
                    <p className="mt-1 text-[19px] font-bold text-white tabular-nums">
                      {formatMoney(est.floor_price, est.currency_symbol, est.currency)}
                    </p>
                    <p className="text-[11px] text-slate-400">Minimum without losing margin</p>
                  </div>

                  <div className="rounded-2xl border border-blue-400/40 bg-blue-500/20 px-4 py-3 ring-1 ring-blue-400/25">
                    <span className="text-[11px] font-bold tracking-wide text-blue-200 uppercase">
                      Sweet Spot · Ask This
                    </span>
                    <p className="mt-1 text-[19px] font-extrabold text-white tabular-nums">
                      {formatMoney(est.recommended_price, est.currency_symbol, est.currency)}
                    </p>
                    <p className="text-[11px] text-blue-200/90">Fair market rate + QA buffer</p>
                  </div>

                  <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
                    <span className="text-[11px] font-semibold tracking-wide text-slate-300 uppercase">
                      Premium Ceiling
                    </span>
                    <p className="mt-1 text-[19px] font-bold text-white tabular-nums">
                      {formatMoney(est.ceiling_price, est.currency_symbol, est.currency)}
                    </p>
                    <p className="text-[11px] text-slate-400">Full polish &amp; revision buffer</p>
                  </div>
                </div>
              </div>

              {/* Right Side Quick Stats + Primary Action */}
              <div className="flex flex-col justify-between rounded-2xl border border-white/12 bg-white/6 p-5">
                <div className="space-y-3.5">
                  <div className="flex items-center justify-between gap-2 text-[13px]">
                    <span className="inline-flex items-center gap-2 text-slate-300">
                      <Clock size={14} className="text-blue-300" aria-hidden />
                      Estimated Effort
                    </span>
                    <strong className="font-bold text-white tabular-nums">
                      {est.total_hours_min}–{est.total_hours_max} hrs
                    </strong>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[13px]">
                    <span className="inline-flex items-center gap-2 text-slate-300">
                      <Layers size={14} className="text-indigo-300" aria-hidden />
                      Delivery Window
                    </span>
                    <strong className="font-bold text-white tabular-nums">
                      {est.estimated_weeks_min}–{est.estimated_weeks_max} weeks
                    </strong>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[13px]">
                    <span className="inline-flex items-center gap-2 text-slate-300">
                      <Gauge size={14} className="text-emerald-300" aria-hidden />
                      Scope Confidence
                    </span>
                    <strong className="font-bold text-white tabular-nums">
                      {est.confidence_score}% (±{est.uncertainty_pct}%)
                    </strong>
                  </div>
                </div>

                {est.rush_reason && (
                  <p className="mt-4 rounded-xl border border-amber-400/30 bg-amber-500/15 px-3 py-2 text-[12px] text-amber-100">
                    {est.rush_reason}
                  </p>
                )}

                <button
                  type="button"
                  onClick={() => openInFinalDoc(est)}
                  className="mt-5 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-[13.5px] font-bold text-slate-950 shadow-md transition-all hover:-translate-y-0.5 hover:bg-blue-50"
                >
                  Add this quote to Final Document
                  <ArrowRight size={15} aria-hidden />
                </button>
              </div>
            </div>

            {/* CLIENT BUDGET REALITY CHECK (When client mentioned a budget!) */}
            {est.budget_comparison && (
              <div
                className={`flex flex-wrap items-start justify-between gap-4 border-t px-6 py-4 ${
                  est.budget_comparison.status === 'generous' ||
                  est.budget_comparison.status === 'healthy'
                    ? 'border-emerald-200 bg-emerald-50/70'
                    : est.budget_comparison.status === 'tight'
                      ? 'border-amber-200 bg-amber-50/75'
                      : 'border-rose-200 bg-rose-50/75'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {est.budget_comparison.status === 'healthy' ||
                    est.budget_comparison.status === 'generous' ? (
                      <CheckCircle2 size={16} className="text-emerald-600" aria-hidden />
                    ) : (
                      <AlertTriangle
                        size={16}
                        className={
                          est.budget_comparison.status === 'tight'
                            ? 'text-amber-600'
                            : 'text-rose-600'
                        }
                        aria-hidden
                      />
                    )}
                    <span className="text-[13px] font-bold text-slate-900">
                      Client Budget Reality Check ({est.budget_comparison.client_budget_raw})
                    </span>
                  </div>
                  <p className="mt-1 text-[13.5px] font-medium text-slate-700">
                    {est.budget_comparison.verdict}
                  </p>
                  <p className="mt-2 rounded-xl border border-slate-200/80 bg-white/90 px-3.5 py-2.5 text-[13px] text-slate-700">
                    <span className="font-bold text-blue-700">Suggested reply: </span>
                    &ldquo;{est.budget_comparison.suggested_reply}&rdquo;
                  </p>
                </div>
                <button
                  type="button"
                  className="btn-secondary shrink-0 py-1.5 text-[12.5px]"
                  onClick={() =>
                    void copy('Negotiation reply', async () => est.budget_comparison!.suggested_reply)
                  }
                >
                  <Copy size={13} aria-hidden />
                  Copy reply
                </button>
              </div>
            )}
          </section>

          {/* 2-COLUMN DETAILS: LINE-BY-LINE BREAKDOWN + RISKS & RAG PRECEDENTS */}
          <div className="stagger-grid grid items-start gap-6 lg:grid-cols-[minmax(0,62fr)_minmax(0,38fr)]">
            {/* LEFT: TRANSPARENT LINE-ITEM EFFORT & MARKET BREAKDOWN */}
            <section
              aria-labelledby="breakdown-title"
              className="overflow-hidden rounded-2xl border border-slate-200/85 bg-white/95 shadow-2xs"
            >
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-5 py-3.5">
                <h3
                  id="breakdown-title"
                  className="flex items-center gap-2 text-[15px] font-bold text-slate-950"
                >
                  <IndianRupee size={16} className="text-blue-600" aria-hidden />
                  Line-by-line market breakdown
                </h3>
                <span className="text-[12px] font-semibold text-slate-400">
                  {est.line_items.length} components
                </span>
              </div>

              <div className="divide-y divide-slate-100">
                {est.line_items.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-start justify-between gap-4 px-5 py-4 transition-colors hover:bg-slate-50/60"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-[14px] font-bold text-slate-900">{item.label}</p>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold ${
                            item.source === 'rush'
                              ? 'bg-amber-100 text-amber-800'
                              : item.source === 'feature_driver'
                                ? 'bg-blue-50 text-blue-700'
                                : item.source === 'confirmed'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {item.category}
                        </span>
                      </div>
                      <p className="mt-1 text-[12.5px] leading-relaxed text-slate-500">
                        {item.note}
                      </p>
                    </div>

                    <div className="shrink-0 text-right tabular-nums">
                      <p className="text-[14px] font-bold text-slate-950">
                        {formatMoney(item.amount_min, est.currency_symbol, est.currency)} –{' '}
                        {formatMoney(item.amount_max, est.currency_symbol, est.currency)}
                      </p>
                      <p className="text-[11.5px] font-medium text-slate-400">
                        {item.hours_max > 0 ? `${item.hours_min}–${item.hours_max} hrs` : '+25% rush'}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* RIGHT: UNPRICED SCOPE RISKS + RAG PRECEDENTS */}
            <div className="space-y-5">
              {/* Unpriced Scope Risk Guardrail */}
              <section
                aria-labelledby="risks-title"
                className="overflow-hidden rounded-2xl border border-amber-200/80 bg-white/95 shadow-2xs"
              >
                <div className="flex items-center justify-between gap-2 border-b border-amber-100 bg-amber-50/55 px-5 py-3.5">
                  <h3
                    id="risks-title"
                    className="flex items-center gap-2 text-[14.5px] font-bold text-slate-950"
                  >
                    <ShieldAlert size={16} className="text-amber-600" aria-hidden />
                    Unpriced scope risks
                  </h3>
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800 tabular-nums">
                    ±{est.uncertainty_pct}%
                  </span>
                </div>

                <div className="p-5">
                  {est.unpriced_risks.length > 0 ? (
                    <>
                      <p className="text-[12.5px] text-slate-500">
                        Hold off on a locked fixed price until the client clarifies these open
                        drivers:
                      </p>
                      <ul className="mt-3 space-y-2">
                        {est.unpriced_risks.map((risk, idx) => (
                          <li
                            key={idx}
                            className="flex items-start gap-2 rounded-xl border border-amber-200/60 bg-amber-50/35 px-3 py-2 text-[12.5px] text-slate-700"
                          >
                            <span
                              className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500"
                              aria-hidden
                            />
                            <span>{risk}</span>
                          </li>
                        ))}
                      </ul>
                      <Link
                        to={`/p/${project.id}/reply`}
                        className="mt-4 inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-blue-600 hover:text-blue-700"
                      >
                        Clarify these in 1-to-1 Chat
                        <ArrowRight size={13} aria-hidden />
                      </Link>
                    </>
                  ) : (
                    <div className="flex items-center gap-2 text-[13px] font-medium text-emerald-700">
                      <CheckCircle2 size={16} aria-hidden />
                      No major unpriced scope gaps — safe to send a fixed quote!
                    </div>
                  )}
                </div>
              </section>

              {/* RAG Past Precedents ($0 Retrieval) */}
              <section
                aria-labelledby="precedents-title"
                className="overflow-hidden rounded-2xl border border-slate-200/85 bg-white/95 shadow-2xs"
              >
                <div className="flex items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-5 py-3.5">
                  <h3
                    id="precedents-title"
                    className="flex items-center gap-2 text-[14.5px] font-bold text-slate-950"
                  >
                    <BookOpen size={15.5} className="text-blue-600" aria-hidden />
                    Your RAG rate precedents
                  </h3>
                  <Link
                    to="/rag"
                    className="text-[12px] font-semibold text-blue-600 hover:text-blue-700"
                  >
                    Add rate card →
                  </Link>
                </div>

                <div className="p-5">
                  {est.rag_precedents.length > 0 ? (
                    <ul className="space-y-2.5">
                      {est.rag_precedents.map((cite) => (
                        <li
                          key={cite.chunk_id}
                          className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3 text-[12.5px]"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-slate-900">{cite.document_title}</span>
                            <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10.5px] font-bold text-blue-700 tabular-nums">
                              {Math.round(cite.score * 100)}% match
                            </span>
                          </div>
                          <p className="mt-1 line-clamp-3 text-slate-600">{cite.excerpt}</p>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-4 text-center text-[12.5px] text-slate-500">
                      <Sparkles size={16} className="mx-auto mb-1.5 text-blue-500" aria-hidden />
                      Upload your agency rate card or past proposals in{' '}
                      <Link to="/rag" className="font-semibold text-blue-600 hover:underline">
                        Knowledge Base
                      </Link>{' '}
                      to see your own past pricing here automatically.
                    </div>
                  )}
                </div>
              </section>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
