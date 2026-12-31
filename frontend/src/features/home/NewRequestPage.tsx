import { useMutation, useQuery } from '@tanstack/react-query'
import {
  ArrowRight,
  CheckCircle2,
  FileCheck2,
  MessageCircleHeart,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { api } from '../../api/client'
import { errorMessage } from '../../api/errors'
import { codePointLength } from '../../lib/textRanges'
import { FALLBACK_SAMPLES } from './samples'

const DRAFT_KEY = 'briefready.draft'
const MIN = 10
const MAX = 6_000
const COUNT_FROM = 5_000

function readDraft(): { text: string } {
  try {
    const saved = JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? '{}')
    return { text: saved.text ?? '' }
  } catch {
    return { text: '' }
  }
}

export function NewRequestPage() {
  const location = useLocation()
  const navState = location.state as { sampleText?: string } | null
  const [draft, setDraft] = useState<{ text: string }>(() =>
    navState?.sampleText ? { text: navState.sampleText } : readDraft(),
  )
  const navigate = useNavigate()
  const box = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    box.current?.focus()
  }, [])

  function update(change: Partial<typeof draft>) {
    const next = { ...draft, ...change }
    setDraft(next)
    try {
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify(next))
    } catch {
      // Storage can be unavailable; the text is still on screen.
    }
  }

  const create = useMutation({
    mutationFn: () => api.createProject({ request_text: draft.text }),
    onSuccess: ({ project_id, run }) => {
      sessionStorage.removeItem(DRAFT_KEY)
      const reusedQuestions =
        run.notices.includes('same_request_reused') ||
        run.notices.includes('similar_request_reused')
      void navigate(`/p/${project_id}/${reusedQuestions ? 'reply' : 'review'}`)
    },
  })

  const fetched = useQuery({ queryKey: ['samples'], queryFn: api.listSamples, retry: false })
  const samples = fetched.data?.length ? fetched.data : FALLBACK_SAMPLES

  const trimmed = draft.text.trim()
  const length = codePointLength(trimmed)
  const ready = length >= MIN && length <= MAX && /\p{L}/u.test(trimmed)

  function submit() {
    if (ready && !create.isPending) create.mutate()
  }

  return (
    <div className="relative mx-auto max-w-4xl px-4 py-12 sm:px-6 sm:py-16">
      {/* Breathing Luminous Spotlight Behind Composer */}
      <div
        aria-hidden="true"
        className="animate-glow-breathe pointer-events-none absolute top-14 left-1/2 -z-10 h-72 w-[36rem] rounded-full bg-gradient-to-r from-blue-400/24 via-indigo-400/20 to-emerald-400/18 blur-3xl"
      />

      {/* Centered Editorial Heading */}
      <div className="animate-card-enter mb-8 text-center">
        <span className="animate-float-badge inline-flex items-center gap-1.5 rounded-full border border-blue-200/80 bg-blue-50/90 px-3.5 py-1 text-[12px] font-semibold text-blue-700 shadow-2xs">
          <Sparkles size={12.5} aria-hidden />
          Evidence-Locked AI · Zero Guesswork
        </span>
        <h1 className="mt-4 text-[32px] font-extrabold tracking-tight text-slate-950 sm:text-[42px]">
          Turn any client message into an{' '}
          <span className="bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent">
            honest brief.
          </span>
        </h1>
        <p className="mx-auto mt-3 max-w-xl text-[15.5px] leading-relaxed text-slate-500">
          Paste a WhatsApp thread, email, or rough note. We lock every confirmed requirement to
          exact client words and draft your next follow-up questions.
        </p>
      </div>

      {/* Flagship Spotlight Composer Card */}
      <form
        className="animate-card-enter overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-[0_20px_50px_-15px_rgba(15,23,42,0.12),0_2px_6px_rgba(15,23,42,0.04)] transition-shadow focus-within:border-blue-400 focus-within:shadow-[0_24px_60px_-12px_rgba(37,99,235,0.2)]"
        onSubmit={(event) => {
          event.preventDefault()
          submit()
        }}
      >
        <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/60 px-6 py-3.5">
          <label htmlFor="request" className="text-[13.5px] font-bold text-slate-900">
            Client message
          </label>
          <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-slate-500">
            <span
              className={`h-1.5 w-1.5 rounded-full ${ready ? 'bg-emerald-500' : 'bg-slate-300'}`}
              aria-hidden
            />
            {length > MAX
              ? `${length.toLocaleString('en-GB')} / 6,000 (too long)`
              : length >= COUNT_FROM
                ? `${length.toLocaleString('en-GB')} / 6,000 chars`
                : ready
                  ? 'Ready to analyse'
                  : 'Paste at least a sentence'}
          </span>
        </div>

        <div className="p-5 sm:p-6">
          <textarea
            id="request"
            ref={box}
            className="client-words block min-h-48 w-full resize-y border-0 bg-transparent p-0 text-[16.5px] leading-relaxed text-slate-900 placeholder:text-slate-400 focus:outline-none"
            rows={7}
            placeholder="Paste what the client sent — e.g. 'Hey, we need an online shop for our bakery with UPI payments and cake delivery by next month...'"
            value={draft.text}
            aria-describedby="request-help privacy"
            onChange={(event) => update({ text: event.target.value })}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
                event.preventDefault()
                submit()
              }
            }}
          />

          {create.isError && (
            <p role="alert" className="mt-3 text-[13.5px] font-medium text-missing">
              {errorMessage(create.error)}
            </p>
          )}
        </div>

        {/* Integrated Composer Footer Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/70 px-5 py-3.5 sm:px-6">
          <p id="request-help" className="text-[12.5px] text-slate-500">
            Press <kbd className="rounded border border-slate-300 bg-white px-1.5 py-0.5 font-sans text-[11px] font-semibold text-slate-700">Ctrl</kbd>{' '}
            +{' '}
            <kbd className="rounded border border-slate-300 bg-white px-1.5 py-0.5 font-sans text-[11px] font-semibold text-slate-700">Enter</kbd>{' '}
            to analyse
          </p>

          <button
            type="submit"
            className="group btn-primary px-6 py-2.5 text-[14.5px]"
            disabled={!ready || create.isPending}
          >
            {create.isPending ? 'Analysing…' : 'Analyse request'}
            <ArrowRight
              size={15}
              className="transition-transform duration-200 group-hover:translate-x-0.5"
              aria-hidden
            />
          </button>
        </div>
      </form>

      {/* Interactive Sample Starter Cards */}
      <div className="mt-6">
        <p className="mb-2.5 text-center text-[12px] font-semibold tracking-wider text-slate-400 uppercase">
          Or try a real client sample
        </p>
        <div className="stagger-grid grid gap-3 sm:grid-cols-3">
          {samples.map((sample, idx) => (
            <button
              key={sample.id}
              type="button"
              onClick={() => {
                update({ text: sample.text })
                box.current?.focus()
              }}
              style={{ animationDelay: `${-idx * 1.4}s` }}
              className="float-card animate-float-gentle group rounded-2xl border border-slate-200/90 bg-white/95 p-3.5 text-left shadow-xs"
            >
              <p className="flex items-center justify-between text-[13px] font-bold text-slate-900 group-hover:text-blue-700">
                <span>{sample.label}</span>
                <ArrowRight
                  size={13}
                  className="text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-blue-600"
                  aria-hidden
                />
              </p>
              <p className="mt-1 line-clamp-2 text-[12px] leading-relaxed text-slate-500">
                “{sample.text}”
              </p>
            </button>
          ))}
        </div>
      </div>

      {/* Clean 3-Step Value Strip */}
      <div className="stagger-grid mt-10 grid gap-4 border-t border-slate-200/80 pt-8 text-[13px] sm:grid-cols-3">
        <div className="flex items-start gap-2.5">
          <span className="animate-float-slow flex h-8 w-8 flex-none items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200/60">
            <CheckCircle2 size={15} aria-hidden />
          </span>
          <div>
            <p className="font-semibold text-slate-900">Quote-locked review</p>
            <p className="mt-0.5 text-slate-500">Every confirmed item links to exact client words.</p>
          </div>
        </div>
        <div className="flex items-start gap-2.5">
          <span className="animate-float-medium flex h-8 w-8 flex-none items-center justify-center rounded-xl bg-blue-50 text-blue-600 ring-1 ring-blue-200/60">
            <MessageCircleHeart size={15} aria-hidden />
          </span>
          <div>
            <p className="font-semibold text-slate-900">1-to-1 reply coaching</p>
            <p className="mt-0.5 text-slate-500">Paste client replies to auto-check what&apos;s left.</p>
          </div>
        </div>
        <div className="flex items-start gap-2.5">
          <span className="animate-float-reverse flex h-8 w-8 flex-none items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-200/60">
            <FileCheck2 size={15} aria-hidden />
          </span>
          <div>
            <p className="font-semibold text-slate-900">Export-ready brief</p>
            <p className="mt-0.5 text-slate-500">Clean scope &amp; checklist with zero assumptions.</p>
          </div>
        </div>
      </div>

      <p
        id="privacy"
        className="mt-6 flex items-center justify-center gap-1.5 text-center text-[12px] text-slate-400"
      >
        <ShieldCheck size={14} className="flex-none text-emerald-600" aria-hidden />
        <span>
          Analysed via Groq and auto-deleted after 30 days. Remove passwords and personal info first.
        </span>
      </p>
    </div>
  )
}
