import {
  ArrowLeftRight,
  CheckCircle2,
  Copy,
  FileCheck2,
  MessageCircleQuestion,
  MousePointerClick,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { useState } from 'react'

type PreviewItem = {
  id: 'budget' | 'payments' | 'timeline'
  badge: string
  quote: string
  question: string
  tone: 'emerald' | 'violet' | 'amber'
}

const PREVIEW_ITEMS: PreviewItem[] = [
  {
    id: 'budget',
    badge: 'Confirmed · Budget',
    quote: '“Budget is ₹40,000. 3 pages is enough.”',
    question: 'Locked verbatim — no follow-up needed on budget or page count.',
    tone: 'emerald',
  },
  {
    id: 'payments',
    badge: 'Clash · Payments',
    quote: '“pay by card” vs “no online payments”',
    question: '“Card online or cash on pickup — which is right?”',
    tone: 'violet',
  },
  {
    id: 'timeline',
    badge: 'Unclear · Timeline',
    quote: '“We need it ASAP” → needs exact date',
    question: '“You mentioned ASAP — what exact launch date do you need?”',
    tone: 'amber',
  },
]

export function Hero3DScene() {
  const [hovering, setHovering] = useState(false)
  const [tilt, setTilt] = useState({ x: 4, y: -6 })
  const [glare, setGlare] = useState({ x: 50, y: 28 })
  const [activeId, setActiveId] = useState<PreviewItem['id']>('payments')

  const activeItem = PREVIEW_ITEMS.find((i) => i.id === activeId) ?? PREVIEW_ITEMS[1]!

  function handleMouseMove(event: React.MouseEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect()
    const px = (event.clientX - rect.left) / rect.width
    const py = (event.clientY - rect.top) / rect.height
    setHovering(true)
    setTilt({
      x: (0.5 - py) * 10,
      y: (px - 0.5) * 12,
    })
    setGlare({ x: px * 100, y: py * 100 })
  }

  function handleMouseLeave() {
    setHovering(false)
    setTilt({ x: 4, y: -6 })
    setGlare({ x: 50, y: 28 })
  }

  return (
    <div
      className="relative flex w-full flex-col items-center justify-center px-2 py-4 select-none sm:px-6"
      style={{ perspective: '1300px' }}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
    >
      {/* Subtle Dot-Grid Architectural Stage */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-3xl"
        style={{
          backgroundImage: 'radial-gradient(circle at 1px 1px, #cbd5e1 1px, transparent 0)',
          backgroundSize: '22px 22px',
          opacity: 0.55,
          maskImage: 'radial-gradient(ellipse 78% 78% at 50% 48%, #000 45%, transparent 100%)',
          WebkitMaskImage: 'radial-gradient(ellipse 78% 78% at 50% 48%, #000 45%, transparent 100%)',
        }}
      />

      {/* Luminous Ambient Multi-Tone Halo Behind 3D Window */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-1/2 h-[340px] w-[380px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-gradient-to-tr from-blue-500/20 via-indigo-400/16 to-emerald-400/16 blur-3xl"
      />

      {/* Multi-Layer 3D Perspective Stage */}
      <div
        className={`relative flex w-full max-w-[440px] flex-col gap-3.5 transition-transform duration-300 ease-out ${
          hovering ? '' : 'animate-gentle-sway'
        }`}
        style={{
          transformStyle: 'preserve-3d',
          transform: hovering ? `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)` : undefined,
        }}
      >
        {/* TOP FLOATING SATELLITE PILLS — Cleanly ABOVE the window (Zero Overlap!) */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 px-1"
          style={{ transform: 'translateZ(36px)' }}
        >
          <div className="animate-float-slow inline-flex items-center gap-2 rounded-full border border-emerald-200/90 bg-white/95 px-3 py-1.5 shadow-[0_10px_24px_-8px_rgba(16,185,129,0.28)] backdrop-blur-md">
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
              <CheckCircle2 size={12.5} aria-hidden />
            </span>
            <div className="leading-tight">
              <span className="text-[11.5px] font-bold text-slate-900">Evidence Locked</span>
              <span className="ml-1.5 text-[11px] font-medium text-emerald-700">· 0 invented</span>
            </div>
          </div>

          <div className="animate-float-medium inline-flex items-center gap-2 rounded-full border border-violet-200/90 bg-white/95 px-3 py-1.5 shadow-[0_10px_24px_-8px_rgba(124,58,237,0.25)] backdrop-blur-md">
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-violet-100 text-violet-600">
              <ArrowLeftRight size={12} aria-hidden />
            </span>
            <div className="leading-tight">
              <span className="text-[11.5px] font-bold text-slate-900">Clash Caught</span>
              <span className="ml-1.5 text-[11px] font-medium text-violet-700">· 2 phrases</span>
            </div>
          </div>
        </div>

        {/* CENTERPIECE 3D PRODUCT WINDOW CARD */}
        <div className="relative" style={{ transformStyle: 'preserve-3d' }}>
          {/* LAYER 0: Soft Ground Depth Plate */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-3 inset-y-2 rounded-3xl border border-blue-200/60 bg-gradient-to-br from-blue-100/60 to-indigo-100/50 shadow-xl"
            style={{ transform: 'translateZ(-30px) translateY(10px)' }}
          />

          {/* LAYER 1: Elevated Glass App Window */}
          <div
            className="relative w-full overflow-hidden rounded-2xl border border-slate-200/90 bg-white/96 text-slate-950 shadow-[0_28px_64px_-22px_rgba(37,99,235,0.22),0_4px_14px_rgba(15,23,42,0.06)] backdrop-blur-md"
            style={{ transform: 'translateZ(0px)' }}
          >
            {/* Dynamic Cursor Specular Sheen */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 transition-opacity duration-300"
              style={{
                background: `radial-gradient(280px circle at ${glare.x}% ${glare.y}%, rgba(37, 99, 235, 0.09), transparent 65%)`,
              }}
            />

            {/* Animated Scanning Beam */}
            <div
              aria-hidden="true"
              className="animate-scan-beam pointer-events-none absolute inset-x-0 z-10 h-10 bg-gradient-to-b from-transparent via-blue-500/12 to-transparent"
            >
              <div className="mt-5 h-[1.5px] w-full bg-gradient-to-r from-transparent via-blue-500/65 to-transparent" />
            </div>

            {/* Crisp App Window Top Chrome */}
            <div className="relative flex items-center justify-between border-b border-slate-100 bg-slate-50/90 px-4 py-2.5">
              <div className="flex items-center gap-1.5" aria-hidden>
                <span className="h-2.5 w-2.5 rounded-full bg-rose-400/85" />
                <span className="h-2.5 w-2.5 rounded-full bg-amber-400/85" />
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/85" />
              </div>

              <span className="rounded-md border border-slate-200/80 bg-white px-2.5 py-0.5 text-[10.5px] font-semibold text-slate-500 shadow-2xs">
                briefready.app / review
              </span>

              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                Verified
              </span>
            </div>

            {/* Project Header Inside Window */}
            <div className="relative flex items-center justify-between gap-3 px-4 pt-3.5 pb-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-sm shadow-blue-600/30">
                  <FileCheck2 size={15} aria-hidden />
                </span>
                <div>
                  <p className="text-[13.5px] font-bold tracking-tight text-slate-950">
                    Modern Crumb Bakery
                  </p>
                  <p className="text-[11px] font-medium text-slate-500">Live Evidence Check</p>
                </div>
              </div>
              <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                Website
              </span>
            </div>

            {/* Interactive Evidence Rows */}
            <div className="relative space-y-2 px-4 pb-3.5 text-[12.5px]">
              {PREVIEW_ITEMS.map((item) => {
                const isSelected = item.id === activeItem.id
                const toneClasses =
                  item.tone === 'emerald'
                    ? isSelected
                      ? 'border-emerald-300 bg-emerald-50/80 ring-2 ring-emerald-500/15 border-l-emerald-500'
                      : 'border-emerald-200/70 bg-emerald-50/40 hover:bg-emerald-50/75 border-l-emerald-500'
                    : item.tone === 'violet'
                      ? isSelected
                        ? 'border-violet-300 bg-violet-50/85 ring-2 ring-violet-500/15 border-l-violet-500'
                        : 'border-violet-200/70 bg-violet-50/40 hover:bg-violet-50/75 border-l-violet-500'
                      : isSelected
                        ? 'border-amber-300 bg-amber-50/85 ring-2 ring-amber-500/15 border-l-amber-500'
                        : 'border-amber-200/70 bg-amber-50/40 hover:bg-amber-50/75 border-l-amber-500'

                const labelColor =
                  item.tone === 'emerald'
                    ? 'text-emerald-700'
                    : item.tone === 'violet'
                      ? 'text-violet-700'
                      : 'text-amber-700'

                return (
                  <button
                    key={item.id}
                    type="button"
                    onMouseEnter={() => setActiveId(item.id)}
                    onClick={() => setActiveId(item.id)}
                    className={`block w-full cursor-pointer rounded-xl border border-l-[3px] px-3.5 py-2.5 text-left transition-all duration-200 ${toneClasses}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-[11.5px] font-bold ${labelColor}`}>{item.badge}</span>
                      {item.tone === 'emerald' ? (
                        <ShieldCheck size={13.5} className="text-emerald-600" aria-hidden />
                      ) : item.tone === 'violet' ? (
                        <ArrowLeftRight size={13.5} className="text-violet-600" aria-hidden />
                      ) : (
                        <Sparkles size={13.5} className="text-amber-600" aria-hidden />
                      )}
                    </div>
                    <p className="mt-1 font-serif text-[13.5px] leading-snug text-slate-800">
                      {item.quote}
                    </p>
                  </button>
                )
              })}
            </div>

            {/* Bottom Confidence Meter Strip */}
            <div className="relative flex items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/75 px-4 py-2.5 text-[11.5px]">
              <span className="font-semibold text-slate-500">Quote Match</span>
              <div className="flex items-center gap-2.5">
                <div className="h-1.5 w-24 overflow-hidden rounded-full bg-slate-200">
                  <div className="h-full w-full rounded-full bg-gradient-to-r from-emerald-500 via-blue-500 to-indigo-500" />
                </div>
                <span className="font-bold text-slate-900 tabular-nums">100% Exact</span>
              </div>
            </div>
          </div>
        </div>

        {/* BOTTOM FLOATING CALLOUT — Cleanly BELOW the window (Zero Overlap!) */}
        <div
          className="animate-float-reverse rounded-2xl border border-blue-500/30 bg-gradient-to-r from-slate-900 via-blue-950 to-indigo-950 px-4 py-3 text-white shadow-[0_18px_38px_-12px_rgba(37,99,235,0.42)]"
          style={{ transform: 'translateZ(42px)' }}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-blue-300 uppercase">
                <MessageCircleQuestion size={13} aria-hidden />
                {activeItem.tone === 'emerald' ? 'Quote-locked fact' : 'Ask your client'}
              </div>
              <p className="mt-1 text-[12.5px] leading-snug font-medium text-slate-100">
                {activeItem.question}
              </p>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-white/15 bg-white/10 px-2 py-1 text-[10.5px] font-semibold text-blue-100">
              <Copy size={11} aria-hidden />
              Copy
            </span>
          </div>
        </div>
      </div>

      {/* Clean non-overlapping caption in normal flow */}
      <p className="mt-5 inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white/80 px-3 py-1 text-[11px] font-medium text-slate-500 shadow-2xs backdrop-blur-sm">
        <MousePointerClick size={12} className="text-blue-600" aria-hidden />
        Hover rows or tilt preview to inspect
      </p>
    </div>
  )
}
