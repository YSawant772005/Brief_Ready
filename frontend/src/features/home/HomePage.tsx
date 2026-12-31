import { useQuery } from '@tanstack/react-query'
import {
  ArrowLeftRight,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  FileCheck2,
  Lock,
  MessageCircleQuestion,
  MessageSquareText,
  Printer,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from 'lucide-react'
import { Link, useNavigate } from 'react-router'
import { api } from '../../api/client'
import { StatusLabel } from '../../components/StatusLabel'
import { Hero3DScene } from './Hero3DScene'
import { FALLBACK_SAMPLES } from './samples'

const QUICK_STARTERS = [
  {
    label: 'Bakery store · ₹40k',
    sampleIdx: 1,
    fallbackText: FALLBACK_SAMPLES[1]?.text ?? '',
  },
  {
    label: 'Clinic booking',
    sampleIdx: 2,
    fallbackText: FALLBACK_SAMPLES[2]?.text ?? '',
  },
  {
    label: 'AI support chatbot',
    sampleIdx: -1,
    fallbackText:
      'We need an AI-powered customer support platform that understands customer queries, retrieves answers from our company PDFs, escalates complex issues to human agents, and launches ASAP.',
  },
]

const WORKFLOW_STEPS = [
  {
    num: '01',
    title: 'Paste messy chat',
    desc: 'Drop any WhatsApp thread, email, or rough client note.',
    icon: MessageSquareText,
    tone: 'bg-blue-50 text-blue-600 ring-blue-200/80',
  },
  {
    num: '02',
    title: 'Clarify in 1-to-1 Chat',
    desc: 'Spot contradictions, send ranked questions, paste replies back.',
    icon: ArrowLeftRight,
    tone: 'bg-violet-50 text-violet-600 ring-violet-200/80',
  },
  {
    num: '03',
    title: 'Check Market Value',
    desc: 'Get regional freelance pricing, hours, and a budget reality check.',
    icon: TrendingUp,
    tone: 'bg-emerald-50 text-emerald-600 ring-emerald-200/80',
  },
  {
    num: '04',
    title: 'Export Final PDF / SOW',
    desc: 'Hand over a quote-locked requirements doc with sign-off block.',
    icon: Printer,
    tone: 'bg-amber-50 text-amber-700 ring-amber-200/80',
  },
]

export function HomePage() {
  const navigate = useNavigate()
  const fetched = useQuery({ queryKey: ['samples'], queryFn: api.listSamples, retry: false })
  const samples = fetched.data?.length ? fetched.data : FALLBACK_SAMPLES

  function openStarter(sampleIdx: number, fallbackText: string) {
    const text = sampleIdx >= 0 ? (samples[sampleIdx]?.text ?? fallbackText) : fallbackText
    void navigate('/new', { state: { sampleText: text } })
  }

  return (
    <div className="overflow-x-clip">
      {/* SECTION 1: FLAGSHIP FULL-WIDTH HERO */}
      <section className="relative border-b border-slate-200/80">
        {/* Subtle architectural dot backdrop across full hero width */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10"
          style={{
            backgroundImage: 'radial-gradient(circle at 1px 1px, #cbd5e1 1px, transparent 0)',
            backgroundSize: '28px 28px',
            opacity: 0.35,
            maskImage: 'linear-gradient(to bottom, #000 65%, transparent 100%)',
            WebkitMaskImage: 'linear-gradient(to bottom, #000 65%, transparent 100%)',
          }}
        />

        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] lg:gap-16 lg:py-24">
          <div className="animate-card-enter">
            <span className="animate-float-badge inline-flex items-center gap-2 rounded-full border border-blue-200/90 bg-white/90 px-3.5 py-1.5 text-[12px] font-semibold text-blue-700 shadow-xs backdrop-blur-sm">
              <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" aria-hidden />
              Scope Verification · Market Value · Final PDF SOW
            </span>

            <h1 className="mt-6 text-[42px] leading-[1.03] font-extrabold tracking-tight text-slate-950 sm:text-[56px] lg:text-[62px]">
              See what your client{' '}
              <span className="bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 bg-clip-text text-transparent">
                actually said.
              </span>
            </h1>

            <p className="mt-5 max-w-xl text-[17px] leading-relaxed text-slate-600">
              Paste one messy WhatsApp chat or email. BriefReady locks every confirmed requirement
              to exact client words, calculates fair freelance market value, and builds your final
              client-ready requirements document.
            </p>

            {/* Primary CTA Row */}
            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <Link
                to="/new"
                className="btn-primary px-6 py-3 text-[15px] shadow-[0_10px_28px_-8px_rgba(37,99,235,0.55)]"
              >
                Try it live free
                <ArrowRight size={16} aria-hidden />
              </Link>
              <button
                type="button"
                className="btn-secondary px-5 py-3 text-[15px]"
                onClick={() => openStarter(1, FALLBACK_SAMPLES[1]?.text ?? '')}
              >
                <Sparkles size={15} className="text-blue-600" aria-hidden />
                Load demo chat
              </button>
            </div>

            {/* Instant 1-Click Demo Starters */}
            <div className="mt-5 flex flex-wrap items-center gap-2 text-[12.5px]">
              <span className="font-semibold text-slate-400">Quick try:</span>
              {QUICK_STARTERS.map((starter) => (
                <button
                  key={starter.label}
                  type="button"
                  onClick={() => openStarter(starter.sampleIdx, starter.fallbackText)}
                  className="cursor-pointer rounded-full border border-slate-200/90 bg-white/85 px-3 py-1 font-semibold text-slate-600 shadow-2xs transition-all hover:-translate-y-0.5 hover:border-blue-300 hover:bg-blue-50/70 hover:text-blue-700"
                >
                  {starter.label}
                </button>
              ))}
            </div>

            {/* Cohesive Glass Stat Ribbon */}
            <div className="mt-10 grid grid-cols-2 gap-3 rounded-2xl border border-slate-200/85 bg-white/88 p-4 shadow-[0_12px_32px_-18px_rgba(37,99,235,0.14)] backdrop-blur-md sm:grid-cols-4">
              <div className="px-1">
                <span className="block text-[21px] font-extrabold text-slate-950 tabular-nums">
                  100%
                </span>
                <span className="text-[12px] font-medium text-slate-500">Quote-locked facts</span>
              </div>
              <div className="border-slate-100 px-1 sm:border-l sm:pl-4">
                <span className="block text-[21px] font-extrabold text-blue-600 tabular-nums">
                  5 Markets
                </span>
                <span className="text-[12px] font-medium text-slate-500">INR · USD · GBP · EUR</span>
              </div>
              <div className="border-slate-100 px-1 sm:border-l sm:pl-4">
                <span className="block text-[21px] font-extrabold text-indigo-600 tabular-nums">
                  1-Click
                </span>
                <span className="text-[12px] font-medium text-slate-500">PDF &amp; HTML SOW</span>
              </div>
              <div className="border-slate-100 px-1 sm:border-l sm:pl-4">
                <span className="block text-[21px] font-extrabold text-emerald-600 tabular-nums">
                  $0
                </span>
                <span className="text-[12px] font-medium text-slate-500">Instant quote math</span>
              </div>
            </div>
          </div>

          {/* Interactive Light-Mode 3D Brief Stage */}
          <div className="relative">
            <Hero3DScene />
          </div>
        </div>
      </section>

      {/* SECTION 2: 4-STEP END-TO-END FREELANCE WORKFLOW */}
      <section className="border-b border-slate-200/75 bg-white/75 backdrop-blur-sm">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-[11.5px] font-bold tracking-widest text-blue-600 uppercase">
                End-to-end scoping workflow
              </p>
              <h2 className="mt-1.5 text-[24px] font-extrabold tracking-tight text-slate-950 sm:text-[28px]">
                From messy first message to signed final document
              </h2>
            </div>
            <Link
              to="/new"
              className="inline-flex items-center gap-1.5 text-[13.5px] font-bold text-blue-600 hover:text-blue-700"
            >
              Start a project now
              <ArrowRight size={14} aria-hidden />
            </Link>
          </div>

          <div className="stagger-grid grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {WORKFLOW_STEPS.map((step) => {
              const Icon = step.icon
              return (
                <div
                  key={step.num}
                  className="float-card rounded-2xl border border-slate-200/85 bg-white p-5 shadow-2xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex h-10 w-10 items-center justify-center rounded-xl ring-1 ${step.tone}`}
                    >
                      <Icon size={18} aria-hidden />
                    </span>
                    <span className="font-mono text-[12px] font-bold text-slate-300">
                      {step.num}
                    </span>
                  </div>
                  <h3 className="mt-4 text-[15.5px] font-bold text-slate-950">{step.title}</h3>
                  <p className="mt-1.5 text-[13.5px] leading-relaxed text-slate-500">{step.desc}</p>
                </div>
              )
            })}
          </div>
        </div>
      </section>

      {/* SECTION 3: FLAGSHIP BENTO FEATURE GRID */}
      <section id="features" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-22">
        <div className="mb-12 max-w-2xl">
          <p className="text-[11.5px] font-bold tracking-widest text-blue-600 uppercase">
            Built for real freelance &amp; agency work
          </p>
          <h2 className="mt-2 text-[30px] font-extrabold tracking-tight text-slate-950 sm:text-[36px]">
            Everything you need to scope, price, and protect your work
          </h2>
        </div>

        {/* Top Bento Row: 2 Signature Showcase Cards */}
        <div className="stagger-grid grid gap-6 lg:grid-cols-2">
          {/* Bento 1: Evidence Lock & Clash Radar */}
          <article className="float-card card flex flex-col justify-between overflow-hidden p-6 sm:p-7">
            <div>
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200/80">
                <Lock size={20} aria-hidden />
              </span>
              <h3 className="mt-4 text-[20px] font-bold tracking-tight text-slate-950">
                Evidence Lock &amp; Clash Radar
              </h3>
              <p className="mt-2 text-[14.5px] leading-relaxed text-slate-600">
                Every confirmed line must match a real client quote character-for-character and pass
                a second support check. Contradictions, changes of mind, and timing risks are caught
                before you quote.
              </p>
            </div>

            <div className="mt-6 space-y-2 rounded-2xl border border-slate-200/85 bg-slate-50/80 p-4 text-[13px]">
              <div className="flex items-center justify-between gap-2 rounded-xl bg-white px-3.5 py-2.5 shadow-2xs">
                <span className="font-semibold text-slate-800">
                  &ldquo;Actually 3 pages is enough&rdquo;
                </span>
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                  Verified · Replaces 5
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-xl bg-white px-3.5 py-2.5 shadow-2xs">
                <span className="font-semibold text-slate-800">
                  &ldquo;pay by card&rdquo; vs &ldquo;no online payments&rdquo;
                </span>
                <span className="rounded-full bg-violet-50 px-2.5 py-0.5 text-[11px] font-bold text-violet-700">
                  Clash spotted
                </span>
              </div>
            </div>
          </article>

          {/* Bento 2: Freelancer Market Value Estimator */}
          <article className="float-card relative flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-800 bg-gradient-to-br from-slate-950 via-blue-950 to-indigo-950 p-6 text-white shadow-[0_22px_50px_-22px_rgba(37,99,235,0.45)] sm:p-7">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-20 -right-20 h-56 w-56 rounded-full bg-blue-500/25 blur-3xl"
            />
            <div className="relative">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-blue-500/20 text-blue-300 ring-1 ring-blue-400/30">
                <TrendingUp size={20} aria-hidden />
              </span>
              <h3 className="mt-4 text-[20px] font-bold tracking-tight text-white">
                Freelancer Market Value &amp; Budget Check
              </h3>
              <p className="mt-2 text-[14.5px] leading-relaxed text-slate-300">
                Know what to charge in seconds at $0 extra AI cost. Detects payments, AI chatbots,
                booking flows, and rush deadlines — and compares the client&apos;s stated budget
                against fair market value.
              </p>
            </div>

            <div className="relative mt-6 rounded-2xl border border-white/12 bg-white/8 p-4 backdrop-blur-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <span className="text-[11px] font-bold tracking-wider text-blue-300 uppercase">
                    Recommended Ask · India Mid-Level
                  </span>
                  <p className="mt-0.5 text-[28px] font-extrabold text-white tabular-nums">
                    ₹54,000
                  </p>
                </div>
                <span className="rounded-full bg-amber-400/20 px-2.5 py-1 text-[11px] font-bold text-amber-200 ring-1 ring-amber-400/30">
                  Budget ₹40k · Suggest Phase 1
                </span>
              </div>
              <div className="mt-3 flex flex-wrap gap-2 text-[11.5px] text-slate-300">
                <span className="rounded-lg bg-white/10 px-2.5 py-1">Base Storefront</span>
                <span className="rounded-lg bg-white/10 px-2.5 py-1">Online Payments</span>
                <span className="rounded-lg bg-amber-500/20 px-2.5 py-1 text-amber-200">
                  Rush +25%
                </span>
              </div>
            </div>
          </article>
        </div>

        {/* Bottom Row: 3 Supporting Superpowers */}
        <div className="stagger-grid mt-6 grid gap-6 md:grid-cols-3">
          <article className="float-card card p-6">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600 ring-1 ring-blue-200/80">
              <FileCheck2 size={18} aria-hidden />
            </span>
            <h3 className="mt-4 text-[17px] font-bold text-slate-950">
              Final Requirements Document
            </h3>
            <p className="mt-2 text-[14px] leading-relaxed text-slate-600">
              Generate a branded 8-section SRS / Statement of Work with exclusions, open TBDs,
              optional commercial quote, and sign-off lines. Export as vector PDF, HTML, or Markdown.
            </p>
          </article>

          <article className="float-card card p-6">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 text-violet-600 ring-1 ring-violet-200/80">
              <MessageSquareText size={18} aria-hidden />
            </span>
            <h3 className="mt-4 text-[17px] font-bold text-slate-950">1-to-1 Client Reply Chat</h3>
            <p className="mt-2 text-[14px] leading-relaxed text-slate-600">
              Send ranked follow-up questions in friendly or formal tone, paste the client&apos;s
              reply right back in, and watch the scope board update incrementally.
            </p>
          </article>

          <article className="float-card card p-6">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200/80">
              <BookOpen size={18} aria-hidden />
            </span>
            <h3 className="mt-4 text-[17px] font-bold text-slate-950">
              Studio RAG &amp; $0 Question Reuse
            </h3>
            <p className="mt-2 text-[14px] leading-relaxed text-slate-600">
              Index your past projects, rate cards, and policies for cited answers — and reuse
              proven questions on repeat requests at $0 before the client even replies.
            </p>
          </article>
        </div>
      </section>

      {/* SECTION 4: LIVE EXAMPLE SHOWCASE */}
      <section id="example-wrap" className="border-y border-slate-200/80 bg-white/80 backdrop-blur-sm">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20">
          <div className="grid items-center gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
            <div>
              <p className="text-[11.5px] font-bold tracking-widest text-blue-600 uppercase">
                How it reads a message
              </p>
              <h2 id="example" className="mt-2 text-[28px] font-extrabold tracking-tight text-slate-950">
                Zero assumptions, even on a 5-word brief
              </h2>
              <p className="mt-3 text-[15px] leading-relaxed text-slate-600">
                Even one vague sentence is cleanly separated into what&apos;s proven, what needs
                clarification, and what&apos;s missing — paired with the exact question to ask back.
              </p>

              <div className="float-card animate-float-gentle mt-6 rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm">
                <p className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                  Client message
                </p>
                <p className="mt-3 text-[20px] leading-[1.9] font-medium text-slate-800">
                  <span className="mark mark-confirmed">Build a</span>{' '}
                  <span className="mark mark-unclear">modern</span>{' '}
                  <span className="mark mark-confirmed">website</span>{' '}
                  <span className="mark mark-unclear">quickly</span>.
                </p>
                <div className="mt-4 flex flex-wrap gap-4 border-t border-slate-100 pt-3 text-[12px] font-medium text-slate-500">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-sm bg-emerald-400" aria-hidden />
                    Confirmed
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-sm bg-amber-400" aria-hidden />
                    Unclear
                  </span>
                </div>
              </div>
            </div>

            <div className="space-y-3.5">
              <ul className="stagger-list divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200/90 bg-white text-[14.5px] shadow-sm">
                <li className="flex items-center gap-3.5 px-5 py-4 text-slate-900 transition-colors hover:bg-slate-50/80">
                  <StatusLabel status="confirmed" />
                  <span className="font-semibold">A website is to be built.</span>
                </li>
                <li className="flex items-center gap-3.5 px-5 py-4 text-slate-900 transition-colors hover:bg-slate-50/80">
                  <StatusLabel status="unclear" />
                  <span className="font-semibold">&ldquo;modern&rdquo; and &ldquo;quickly&rdquo;</span>
                </li>
                <li className="flex items-center gap-3.5 px-5 py-4 text-slate-900 transition-colors hover:bg-slate-50/80">
                  <StatusLabel status="missing" />
                  <span className="font-semibold">Pages, features, content, deadline &amp; budget</span>
                </li>
              </ul>

              <div
                className="float-card animate-float-gentle rounded-2xl border border-blue-200/85 bg-gradient-to-r from-blue-50/75 to-indigo-50/45 p-5 text-[14px] shadow-sm"
                style={{ animationDelay: '-2.2s' }}
              >
                <p className="flex items-center gap-1.5 font-bold text-blue-700">
                  <MessageCircleQuestion size={16} aria-hidden />
                  Suggested question to ask the client:
                </p>
                <p className="mt-1.5 leading-relaxed text-slate-700">
                  &ldquo;You mentioned &lsquo;quickly&rsquo;. What exact date do you need it by, and
                  which 2–3 sites have the modern look you want?&rdquo;
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 5: HIGH-IMPACT COBALT CLOSING CTA */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-22">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-blue-950 to-indigo-950 px-6 py-14 text-center text-white shadow-[0_28px_64px_-24px_rgba(37,99,235,0.45)] sm:px-14">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 left-1/2 h-64 w-[28rem] -translate-x-1/2 rounded-full bg-blue-500/25 blur-3xl"
          />
          <span className="relative inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3.5 py-1 text-[12px] font-semibold text-blue-200">
            <ShieldCheck size={13.5} aria-hidden />
            No sign-up · Free to try · Instant results
          </span>
          <h2 className="relative mx-auto mt-4 max-w-2xl text-[28px] font-extrabold tracking-tight text-white sm:text-[38px]">
            Ready to scope, price, and send an honest brief?
          </h2>
          <p className="relative mx-auto mt-3 max-w-xl text-[15.5px] leading-relaxed text-slate-300">
            Paste one client message and get your quote-locked scope board, 1-to-1 follow-up chat,
            freelancer market value, and final PDF requirements doc in seconds.
          </p>
          <div className="relative mt-8 flex flex-wrap items-center justify-center gap-3.5">
            <Link
              to="/new"
              className="inline-flex items-center gap-2 rounded-xl bg-white px-6 py-3 text-[15px] font-bold text-slate-950 shadow-lg transition-all hover:-translate-y-0.5 hover:bg-blue-50"
            >
              Paste a client message
              <ArrowRight size={16} aria-hidden />
            </Link>
            <Link
              to="/projects"
              className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-5 py-3 text-[14.5px] font-semibold text-white backdrop-blur-sm transition-colors hover:bg-white/15"
            >
              <CheckCircle2 size={15} aria-hidden />
              View saved projects
            </Link>
          </div>
        </div>
      </section>
    </div>
  )
}
