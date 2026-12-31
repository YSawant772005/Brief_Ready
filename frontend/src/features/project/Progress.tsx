import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Check,
  FileSearch,
  Loader2,
  Lock,
  ScanText,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { api } from '../../api/client'
import { projectKey } from '../../api/queries'
import type { ProjectDetail, RunState } from '../../api/types'

const STAGES = [
  {
    title: 'Reading the request',
    detail: 'Spotting goals, features, dates, and constraints from the message',
  },
  {
    title: 'Checking every quote',
    detail: 'Verifying every claim character-for-character against exact client words',
  },
  {
    title: 'Looking for missing decisions',
    detail: 'Catching contradictions, vague phrases, and scope gaps before you build',
  },
  {
    title: 'Preparing your review',
    detail: 'Building your Kanban scope board and ranking the best questions to ask',
  },
]

const STAGE_INDEX: Record<RunState, number> = {
  queued: 0,
  extracting: 0,
  verifying: 1,
  discovering: 2,
  done: 3,
  done_limited: 3,
  failed: 3,
}

const isFinished = (state: RunState) =>
  state === 'done' || state === 'done_limited' || state === 'failed'

export function Progress({ project }: { project: ProjectDetail }) {
  const queryClient = useQueryClient()
  const [started] = useState(() => Date.now())
  const [elapsedSec, setElapsedSec] = useState(0)
  const [slow, setSlow] = useState(false)
  const notified = useRef(false)

  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 30_000)
    const tick = setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - started) / 1000))
    }, 1000)
    return () => {
      clearTimeout(timer)
      clearInterval(tick)
    }
  }, [started])

  const run = useQuery({
    queryKey: ['run', project.id],
    queryFn: () => api.getRun(project.id),
    gcTime: 0,
    refetchInterval: (query) => {
      const state = query.state.data?.state ?? project.run.state
      if (isFinished(state)) return false
      return Date.now() - started > 20_000 ? 3000 : 1500
    },
  })

  const state = run.data?.state ?? project.run.state

  useEffect(() => {
    if (isFinished(state) && !notified.current) {
      notified.current = true
      void queryClient.invalidateQueries({ queryKey: projectKey(project.id) })
    }
  }, [state, project.id, queryClient])

  const current = STAGE_INDEX[state]
  const stageLabel = run.data?.stage_label ?? project.run.stage_label
  const pct = Math.min(96, (current + 1) * 24)
  const words = project.request_text.trim().split(/\s+/).filter(Boolean).length

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
      {/* UNIFIED LIVE ANALYSIS STUDIO CARD */}
      <div className="animate-card-enter overflow-hidden rounded-3xl border border-slate-200/85 bg-white/95 shadow-[0_24px_64px_-24px_rgba(37,99,235,0.18),0_2px_8px_rgba(15,23,42,0.04)] backdrop-blur-md">
        {/* Top Animated Shimmer Progress Hairline */}
        <div className="h-[3.5px] w-full overflow-hidden bg-slate-100">
          <div
            className="shimmer-bar h-full transition-all duration-700 ease-out"
            style={{ width: `${pct}%` }}
          />
        </div>

        {/* Studio Header Strip */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 bg-gradient-to-r from-blue-50/70 via-white to-indigo-50/50 px-6 py-5 sm:px-7">
          <div className="flex items-center gap-3.5">
            <span
              className="animate-pulse-ring flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-[0_8px_20px_-6px_rgba(37,99,235,0.55)]"
              aria-hidden
            >
              <Sparkles size={20} />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-[20px] font-bold tracking-tight text-slate-950 sm:text-[22px]">
                  Analysing your client&apos;s request
                </h1>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/90 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                  Evidence Lock
                </span>
              </div>
              <p className="mt-0.5 text-[13px] font-medium text-slate-500">
                {stageLabel} · Checking every line against the client&apos;s exact words
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="rounded-full border border-slate-200/85 bg-white px-3 py-1 text-[12px] font-semibold text-slate-600 tabular-nums shadow-2xs">
              {elapsedSec}s elapsed
            </span>
            <span className="rounded-full bg-blue-600 px-3 py-1 text-[12px] font-bold text-white tabular-nums shadow-xs shadow-blue-600/25">
              {pct}%
            </span>
          </div>
        </div>

        {/* Equal-Height Split Body: Live Scanning Document + Pipeline Timeline */}
        <div className="grid divide-y divide-slate-100 md:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] md:divide-x md:divide-y-0">
          {/* LEFT: LIVE SCANNING MESSAGE STAGE */}
          <section
            className="flex flex-col justify-between bg-slate-50/45 p-6 sm:p-7"
            aria-labelledby="request-title"
          >
            <div>
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2
                  id="request-title"
                  className="flex items-center gap-2 text-[12px] font-bold tracking-wider text-slate-400 uppercase"
                >
                  <ScanText size={14} className="text-blue-600" aria-hidden />
                  The request
                </h2>
                <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-500 ring-1 ring-slate-200/80 tabular-nums">
                  {words} {words === 1 ? 'word' : 'words'}
                </span>
              </div>

              {/* Scanning Document Frame with Live Light Beam */}
              <div className="relative overflow-hidden rounded-2xl border border-blue-200/70 bg-white p-5 shadow-[0_10px_28px_-14px_rgba(37,99,235,0.16)]">
                {/* Animated Scanning Light Beam */}
                <div
                  aria-hidden="true"
                  className="animate-scan-beam pointer-events-none absolute inset-x-0 z-10 h-12 bg-gradient-to-b from-transparent via-blue-500/12 to-transparent"
                >
                  <div className="mt-6 h-[1.5px] w-full bg-gradient-to-r from-transparent via-blue-500/70 to-transparent" />
                </div>

                <p className="relative text-[15px] leading-[1.8] text-slate-700 whitespace-pre-wrap">
                  {project.request_text}
                </p>
              </div>
            </div>

            {/* Quiet Trust Footer Pills */}
            <div className="mt-5 flex flex-wrap items-center gap-2 pt-2 text-[11.5px] font-semibold text-slate-500">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white px-2.5 py-1">
                <Lock size={11.5} className="text-emerald-600" aria-hidden />
                Exact quotes only
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white px-2.5 py-1">
                <FileSearch size={11.5} className="text-blue-600" aria-hidden />
                Clash &amp; gap check
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white px-2.5 py-1">
                <ShieldCheck size={11.5} className="text-indigo-600" aria-hidden />
                Zero invented scope
              </span>
            </div>
          </section>

          {/* RIGHT: CONNECTED STEP TIMELINE */}
          <section className="flex flex-col justify-between p-6 sm:p-7">
            <div>
              <p className="mb-4 text-[12px] font-bold tracking-wider text-slate-400 uppercase">
                Live pipeline
              </p>

              <ol className="relative space-y-2.5">
                {STAGES.map((stage, index) => {
                  const done = index < current
                  const active = index === current
                  return (
                    <li
                      key={stage.title}
                      aria-current={active ? 'step' : undefined}
                      className={`relative flex items-start gap-3.5 rounded-2xl border p-3.5 transition-all duration-300 ${
                        active
                          ? 'border-blue-200/90 bg-blue-50/55 shadow-[0_6px_18px_-10px_rgba(37,99,235,0.28)]'
                          : done
                            ? 'border-emerald-200/60 bg-emerald-50/35'
                            : 'border-transparent bg-slate-50/60 opacity-75'
                      }`}
                    >
                      <div className="mt-0.5 shrink-0">
                        {done ? (
                          <span
                            className="animate-check-pop flex h-7 w-7 items-center justify-center rounded-full bg-emerald-500 text-white shadow-xs"
                            aria-hidden
                          >
                            <Check size={14} strokeWidth={2.5} />
                          </span>
                        ) : active ? (
                          <span
                            className="flex h-7 w-7 items-center justify-center rounded-full bg-blue-600 text-white shadow-xs shadow-blue-600/35"
                            aria-hidden
                          >
                            <Loader2 size={14} className="animate-spin" />
                          </span>
                        ) : (
                          <span
                            className="flex h-7 w-7 items-center justify-center rounded-full border border-slate-200 bg-white text-[11.5px] font-bold text-slate-400 tabular-nums"
                            aria-hidden
                          >
                            {index + 1}
                          </span>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-[14px] font-bold ${
                            active
                              ? 'text-slate-950'
                              : done
                                ? 'text-emerald-800'
                                : 'text-slate-500'
                          }`}
                        >
                          {stage.title}
                          {done && <span className="sr-only">, done</span>}
                        </p>
                        <p
                          className={`mt-0.5 text-[12px] leading-relaxed ${
                            active ? 'text-slate-600' : 'text-slate-400'
                          }`}
                        >
                          {stage.detail}
                        </p>
                      </div>
                    </li>
                  )
                })}
              </ol>
            </div>

            <div role="status" aria-live="polite" className="mt-4 space-y-2 text-[12.5px] text-slate-500">
              {state === 'queued' && (
                <p className="rounded-xl border border-amber-200/80 bg-amber-50/70 px-3.5 py-2.5 text-amber-900">
                  BriefReady checks one request at a time so model limits last. Your place is kept.
                </p>
              )}
              {slow && (
                <p className="rounded-xl border border-blue-200/70 bg-blue-50/60 px-3.5 py-2.5 text-slate-700">
                  Still working — complex requests can take a few extra seconds to double-check
                  every quote.
                </p>
              )}
              {run.isError && (
                <p className="rounded-xl border border-rose-200 bg-rose-50/70 px-3.5 py-2.5 text-rose-800">
                  We can&apos;t check progress right now. We&apos;ll keep trying automatically.
                </p>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
