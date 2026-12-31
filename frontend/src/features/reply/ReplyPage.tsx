import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Database,
  FileCheck2,
  MessageCircleHeart,
  Search,
  Send,
  Sparkles,
  User,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import { api } from '../../api/client'
import { errorMessage } from '../../api/errors'
import { projectKey, useProject } from '../../api/queries'
import type { ProjectDetail, QuestionView, RagMode } from '../../api/types'
import { useAnnounce, useCopy } from '../../components/toastContext'
import { codePointLength } from '../../lib/textRanges'

const MAX_TOTAL_CHARS = 6_000
const REPLY_MARKER = '\n\n--- Client reply ---\n'
const RAW_MARKER = '--- Client reply ---'

function splitThread(requestText: string): { original: string; replies: string[] } {
  const parts = requestText.split(REPLY_MARKER)
  return {
    original: parts[0] ?? requestText,
    replies: parts.slice(1).filter((p) => p.trim().length > 0),
  }
}

function buildClientMessage(
  questions: QuestionView[],
  style: 'friendly' | 'formal',
  hasReply: boolean,
): string {
  const lines = questions.map((q, index) => `${index + 1}. ${q.user_text ?? q.text}`).join('\n')
  if (style === 'formal') {
    return [
      hasReply
        ? 'Thank you for your reply. Before we finalise the brief, could you please confirm the following points?'
        : 'Thank you for sharing your request. Before we finalise the brief, could you please clarify the following points?',
      '',
      lines,
      '',
      'Please let me know at your convenience.',
    ].join('\n')
  }
  return [
    hasReply
      ? 'Hey! Thanks a lot for getting back to me — super helpful.'
      : 'Hey! Thanks for sharing the details — super excited to get started on this.',
    '',
    hasReply
      ? 'Based on your reply, just a couple more quick things so we can lock everything in:'
      : 'Before I lock in the plan, could you quickly clarify a few things?',
    '',
    lines,
    '',
    'No rush at all — reply whenever you get a minute!',
  ].join('\n')
}

export function ReplyPage() {
  const { id = '' } = useParams()
  const { data } = useProject(id)
  return data ? <ClientReply project={data} /> : null
}

export function ClientReply({ project }: { project: ProjectDetail }) {
  const [replyText, setReplyText] = useState('')
  const [style, setStyle] = useState<'friendly' | 'formal'>('friendly')
  const [railTab, setRailTab] = useState<'scope' | 'rag'>('scope')
  const [ragQuestion, setRagQuestion] = useState('')
  const [ragMode, setRagMode] = useState<RagMode>('ai')
  const queryClient = useQueryClient()
  const announce = useAnnounce()
  const copy = useCopy()
  const bottomRef = useRef<HTMLDivElement>(null)

  const { original, replies } = splitThread(project.request_text)
  const hasReply = replies.length > 0
  const latestReplyStart = project.request_text.lastIndexOf(RAW_MARKER)

  const confirmedFromReply =
    latestReplyStart >= 0
      ? project.confirmed.filter(
          (item) =>
            !item.dismissed &&
            item.evidence.some((e) => e.start >= latestReplyStart && e.role !== 'replaced'),
        )
      : []

  const unclearReplyIds = new Set(
    latestReplyStart >= 0
      ? project.unclear
          .filter(
            (item) =>
              !item.dismissed &&
              item.evidence.some((e) => e.start >= latestReplyStart && e.role !== 'replaced'),
          )
          .map((item) => item.id)
      : [],
  )

  const questions = [...project.questions].sort((a, b) => a.rank - b.rank)
  const askFirst = questions.filter((q) => q.bucket === 'ask_first')
  const isFromReply = (q: QuestionView) =>
    hasReply &&
    (q.reason.startsWith("From the client's latest reply:") || unclearReplyIds.has(q.item_id))

  const replyQuestions = askFirst.filter(isFromReply)
  const earlierQuestions = askFirst.filter((q) => !isFromReply(q))
  const nextQuestions = replyQuestions.length > 0 ? replyQuestions : askFirst
  const needsMore = askFirst.length > 0 || project.conflicts.length > 0

  const currentLength = codePointLength(project.request_text.trim())
  const trimmedReply = replyText.trim()
  const replyLength = codePointLength(trimmedReply)
  const remainingChars = Math.max(0, MAX_TOTAL_CHARS - currentLength - REPLY_MARKER.length)
  const tooLong = replyLength > remainingChars
  const canSubmit = replyLength >= 3 && /\p{L}|\p{N}/u.test(trimmedReply) && !tooLong

  const submitReply = useMutation({
    mutationFn: () => api.addClientReply(project.id, { reply_text: trimmedReply }),
    onSuccess: (updated) => {
      setReplyText('')
      queryClient.setQueryData(projectKey(project.id), updated)
      void queryClient.invalidateQueries({ queryKey: ['export', project.id] })
      void queryClient.invalidateQueries({ queryKey: ['rag-documents'] })
      void queryClient.invalidateQueries({ queryKey: ['project-rag', project.id] })
      void queryClient.invalidateQueries({ queryKey: ['projects'] })
      announce('Re-analysing with the client reply')
    },
  })

  const ragContextQuery = useQuery({
    queryKey: ['project-rag', project.id],
    queryFn: () => api.getProjectRagContext(project.id),
    retry: false,
  })
  const ragMatches = ragContextQuery.data ?? []

  const askRagMutation = useMutation({
    mutationFn: (q: string) =>
      api.askRag({ query: q, project_id: project.id, top_k: 4, mode: ragMode }),
  })

  useEffect(() => {
    bottomRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'end' })
  }, [replies.length])

  function handleSubmit() {
    if (canSubmit && !submitReply.isPending) submitReply.mutate()
  }

  const confirmedLive = project.confirmed.filter((i) => !i.dismissed)
  const unclearLive = project.unclear.filter((i) => !i.dismissed)
  const isZeroAiReused =
    !hasReply &&
    (project.run.notices.includes('same_request_reused') ||
      project.run.notices.includes('similar_request_reused'))

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-5 sm:px-6">
      <div className="animate-card-enter card overflow-hidden min-[1020px]:grid min-[1020px]:grid-cols-[minmax(0,1fr)_350px]">
        {/* Left: Elevated 1-to-1 Chat Stream */}
        <section
          aria-label="One-to-one conversation"
          className="flex flex-col bg-white min-[1020px]:border-r min-[1020px]:border-slate-200/80"
        >
          {/* Crisp Status Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 bg-slate-50/50 px-5 py-4 sm:px-6">
            <div className="flex items-center gap-2.5">
              <span
                className="animate-buddy-float flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-sm shadow-blue-600/25"
                aria-hidden
              >
                <MessageCircleHeart size={15} />
              </span>
              <div>
                <h2 className="text-[14px] font-bold leading-tight text-slate-950">
                  BriefReady Buddy
                </h2>
                <p className="text-[12px] text-slate-400">
                  {1 + replies.length}{' '}
                  {replies.length === 0 ? 'client message' : 'client messages'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isZeroAiReused && (
                <span className="animate-float-badge inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11.5px] font-semibold text-emerald-700">
                  <Sparkles size={11} aria-hidden />
                  $0 Reused · AI runs on reply
                </span>
              )}
              {needsMore ? (
                <span className="animate-float-badge inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[12px] font-semibold text-amber-800">
                  <AlertTriangle size={11.5} aria-hidden />
                  {askFirst.length} {askFirst.length === 1 ? 'question' : 'questions'} to ask
                </span>
              ) : (
                <span className="animate-float-badge inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[12px] font-semibold text-emerald-700">
                  <CheckCircle2 size={11.5} aria-hidden />
                  All clear!
                </span>
              )}
            </div>
          </div>

          {/* Conversation Messages */}
          <div className="flex-1 space-y-6 px-5 py-6 sm:px-6">
            {/* Client Original Request Bubble (Right — Electric Cobalt) */}
            <div className="animate-bubble-right flex items-start justify-end gap-2.5">
              <div className="max-w-xl rounded-2xl rounded-tr-sm bg-gradient-to-br from-blue-600 to-indigo-600 px-4 py-3 text-white shadow-md shadow-blue-600/20">
                <p className="mb-1 text-[10.5px] font-semibold tracking-wider text-blue-100 uppercase">
                  Client · Original message
                </p>
                <p className="client-words text-[15px] leading-relaxed text-white whitespace-pre-wrap">
                  {original}
                </p>
              </div>
              <span
                className="flex h-8 w-8 flex-none items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-600"
                aria-hidden
              >
                <User size={14} />
              </span>
            </div>

            {/* Earlier reply rounds */}
            {replies.slice(0, -1).map((reply, index) => (
              <div key={index} className="space-y-4">
                <div className="animate-bubble-left flex items-start gap-2.5">
                  <span
                    className="flex h-8 w-8 flex-none items-center justify-center rounded-xl bg-blue-50 text-blue-600 ring-1 ring-blue-200/70"
                    aria-hidden
                  >
                    <MessageCircleHeart size={14} />
                  </span>
                  <div className="max-w-xl pt-1.5 text-[13.5px] text-slate-500">
                    Checked that message and lined up follow-up questions.
                  </div>
                </div>

                <div className="animate-bubble-right flex items-start justify-end gap-2.5">
                  <div className="max-w-xl rounded-2xl rounded-tr-sm bg-gradient-to-br from-blue-600 to-indigo-600 px-4 py-3 text-white shadow-md shadow-blue-600/20">
                    <p className="mb-1 text-[10.5px] font-semibold tracking-wider text-blue-100 uppercase">
                      Client · Reply #{index + 1}
                    </p>
                    <p className="client-words text-[15px] leading-relaxed text-white whitespace-pre-wrap">
                      {reply}
                    </p>
                  </div>
                  <span
                    className="flex h-8 w-8 flex-none items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-600"
                    aria-hidden
                  >
                    <User size={14} />
                  </span>
                </div>
              </div>
            ))}

            {/* Latest Client Reply Bubble */}
            {hasReply && (
              <div className="animate-bubble-right flex items-start justify-end gap-2.5">
                <div className="max-w-xl rounded-2xl rounded-tr-sm bg-gradient-to-br from-blue-600 to-indigo-600 px-4 py-3 text-white shadow-md shadow-blue-600/20">
                  <p className="mb-1 text-[10.5px] font-semibold tracking-wider text-blue-100 uppercase">
                    Client · Reply #{replies.length}
                  </p>
                  <p className="client-words text-[15px] leading-relaxed text-white whitespace-pre-wrap">
                    {replies[replies.length - 1]}
                  </p>
                </div>
                <span
                  className="flex h-8 w-8 flex-none items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-600"
                  aria-hidden
                >
                  <User size={14} />
                </span>
              </div>
            )}

            {/* Latest BriefReady Buddy Analysis */}
            <div className="animate-bubble-left flex items-start gap-3">
              <span
                className="mt-0.5 flex h-8 w-8 flex-none items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-sm shadow-blue-600/25"
                aria-hidden
              >
                <MessageCircleHeart size={14} />
              </span>
              <div className="min-w-0 flex-1 space-y-4">
                <p className="text-[14.5px] leading-relaxed text-slate-700">
                  <strong className="font-bold text-slate-950">Here&apos;s the latest — </strong>
                  {!hasReply
                    ? isZeroAiReused
                      ? `I recognized this from a past request — gave you the exact same ${askFirst.length} proven questions at $0 (0 AI calls)! Send them to the client, and once you paste their reply below, I'll fire up Groq AI:`
                      : needsMore
                        ? `I read the client's message — ${confirmedLive.length} confirmed so far, and here are the top ${askFirst.length} things you can ask them right now:`
                        : 'everything looks solid already — no urgent questions left! Jump straight to your brief.'
                    : needsMore
                      ? replyQuestions.length > 0
                        ? `I checked their reply! Got ${confirmedFromReply.length} new ${confirmedFromReply.length === 1 ? 'point' : 'points'} confirmed, and spotted ${replyQuestions.length} follow-up ${replyQuestions.length === 1 ? 'question' : 'questions'} triggered directly by what they wrote:`
                        : `I checked their reply! Got ${confirmedFromReply.length} new ${confirmedFromReply.length === 1 ? 'point' : 'points'} confirmed — still ${askFirst.length} open ${askFirst.length === 1 ? 'question' : 'questions'} left to settle:`
                      : 'boom! Their reply settled everything important — no more questions needed. Your honest brief is ready!'}
                </p>

                {confirmedFromReply.length > 0 && (
                  <div className="rounded-xl border border-confirmed/20 bg-confirmed-bg/70 p-3">
                    <p className="mb-1.5 text-[11.5px] font-bold tracking-wide text-confirmed uppercase">
                      Newly confirmed from their reply
                    </p>
                    <ul className="space-y-1 text-[13.5px] text-ink">
                      {confirmedFromReply.map((item) => (
                        <li key={item.id} className="flex items-start gap-2">
                          <Check size={14} className="mt-0.5 flex-none text-confirmed" aria-hidden />
                          <span>{item.user_text ?? item.statement}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {project.conflicts.length > 0 && (
                  <div className="rounded-xl border border-conflict/25 bg-conflict-bg/60 p-3 text-[13.5px]">
                    <p className="font-bold text-conflict">
                      Heads up — {project.conflicts.length}{' '}
                      {project.conflicts.length === 1 ? 'clash' : 'clashes'} spotted!
                    </p>
                    <p className="mt-0.5 text-ink/85">
                      Ask the client below or open the{' '}
                      <Link to={`/p/${project.id}/review`} className="btn-text text-[13.5px]">
                        Review tab
                      </Link>{' '}
                      to compare both quotes side by side.
                    </p>
                  </div>
                )}

                {askFirst.length > 0 ? (
                  <>
                    <ol className="stagger-list divide-y divide-line overflow-hidden rounded-xl border border-line bg-canvas/55">
                      {nextQuestions.map((q) => {
                        const text = q.user_text ?? q.text
                        const fromReply = isFromReply(q)
                        return (
                          <li
                            key={q.id}
                            className={`px-3.5 py-3 transition-colors hover:bg-surface ${
                              fromReply ? 'bg-teal-50/55' : ''
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2.5">
                              <div className="min-w-0 flex-1">
                                {fromReply && (
                                  <span className="mb-1 inline-flex items-center gap-1 rounded-full bg-teal-100 px-2 py-0.5 text-[10.5px] font-bold text-primary-dark">
                                    <Sparkles size={10} aria-hidden />
                                    From their reply
                                  </span>
                                )}
                                <p className="text-[14px] font-semibold leading-snug text-ink">
                                  {q.rank}. {text}
                                </p>
                                <p className="mt-0.5 text-[12.5px] text-muted">{q.reason}</p>
                              </div>
                              <button
                                type="button"
                                className="btn-chip flex-none py-1 text-[12px]"
                                onClick={() => void copy('Question', async () => text)}
                              >
                                <Copy size={11.5} aria-hidden />
                                Copy
                              </button>
                            </div>
                          </li>
                        )
                      })}
                    </ol>

                    {replyQuestions.length > 0 && earlierQuestions.length > 0 && (
                      <details className="text-[13px]">
                        <summary className="tap font-semibold text-muted">
                          Plus {earlierQuestions.length} earlier unanswered{' '}
                          {earlierQuestions.length === 1 ? 'question' : 'questions'}
                        </summary>
                        <ol className="mt-2 list-decimal space-y-1 pl-5 text-muted">
                          {earlierQuestions.map((q) => (
                            <li key={q.id}>{q.user_text ?? q.text}</li>
                          ))}
                        </ol>
                      </details>
                    )}

                    {/* Clean Ready-to-Send Client Message Box */}
                    <div className="rounded-2xl border border-blue-200/80 bg-blue-50/40 p-4">
                      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[12px] font-bold tracking-wide text-blue-700 uppercase">
                          Ready-to-send message
                        </span>
                        <div
                          className="inline-flex rounded-full border border-slate-200 bg-white p-0.5 text-[11.5px] font-semibold shadow-2xs"
                          role="group"
                          aria-label="Message tone"
                        >
                          <button
                            type="button"
                            className={`rounded-full px-3 py-0.5 transition-colors ${
                              style === 'friendly'
                                ? 'bg-blue-600 text-white'
                                : 'text-slate-500 hover:text-slate-950'
                            }`}
                            onClick={() => setStyle('friendly')}
                          >
                            Friendly chat
                          </button>
                          <button
                            type="button"
                            className={`rounded-full px-3 py-0.5 transition-colors ${
                              style === 'formal'
                                ? 'bg-blue-600 text-white'
                                : 'text-slate-500 hover:text-slate-950'
                            }`}
                            onClick={() => setStyle('formal')}
                          >
                            Formal
                          </button>
                        </div>
                      </div>
                      <pre className="font-sans text-[13.5px] leading-relaxed whitespace-pre-wrap text-ink/90">
                        {buildClientMessage(nextQuestions, style, hasReply)}
                      </pre>
                      <div className="mt-3 flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          className="btn-primary py-1.5 text-[13px]"
                          onClick={() =>
                            void copy('Message', async () =>
                              buildClientMessage(nextQuestions, style, hasReply),
                            )
                          }
                        >
                          <Copy size={13.5} aria-hidden />
                          Copy message to send
                        </button>
                        <span className="text-[12px] text-muted">
                          Send it, then paste their reply below 👇
                        </span>
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="flex flex-wrap gap-2.5 pt-1">
                    <Link to={`/p/${project.id}/brief`} className="group btn-primary">
                      Open Project Brief
                      <ArrowRight
                        size={15}
                        className="transition-transform duration-200 group-hover:translate-x-0.5"
                        aria-hidden
                      />
                    </Link>
                    <Link to={`/p/${project.id}/review`} className="btn-secondary">
                      Inspect review
                    </Link>
                  </div>
                )}
              </div>
            </div>

            {submitReply.isPending && (
              <div className="animate-bubble-left flex items-center gap-2.5">
                <span
                  className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-gradient-to-br from-teal-500 to-sky-600 text-white"
                  aria-hidden
                >
                  <MessageCircleHeart size={15} />
                </span>
                <div className="inline-flex items-center gap-1.5 rounded-2xl border border-line bg-surface px-4 py-2.5 text-[13px] text-muted">
                  <span>Reading the client&apos;s reply</span>
                  <span className="typing-dot inline-block h-1.5 w-1.5 rounded-full bg-primary" />
                  <span className="typing-dot inline-block h-1.5 w-1.5 rounded-full bg-primary" />
                  <span className="typing-dot inline-block h-1.5 w-1.5 rounded-full bg-primary" />
                </div>
              </div>
            )}

            <div ref={bottomRef} />
          </div>

          {/* Clean Bottom Reply Composer */}
          <div className="border-t border-slate-200/80 bg-slate-50/80 px-5 py-4 sm:px-6">
            <form
              onSubmit={(event) => {
                event.preventDefault()
                handleSubmit()
              }}
            >
              {submitReply.isError && (
                <p role="alert" className="mb-2 text-[13px] font-medium text-missing">
                  {errorMessage(submitReply.error)}
                </p>
              )}
              <label htmlFor="client-reply" className="sr-only">
                Client reply
              </label>
              <div className="flex items-end gap-2">
                <textarea
                  id="client-reply"
                  className="field min-h-11 flex-1 resize-y py-2.5 text-[14.5px]"
                  rows={2}
                  placeholder="Paste the client's reply here — Groq AI will analyse and update the brief..."
                  value={replyText}
                  onChange={(event) => setReplyText(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
                      event.preventDefault()
                      handleSubmit()
                    }
                  }}
                />
                <button
                  type="submit"
                  className="btn-primary h-11 flex-none px-4"
                  disabled={!canSubmit || submitReply.isPending}
                >
                  <Send size={15} aria-hidden />
                  <span className="hidden sm:inline">
                    {submitReply.isPending ? 'Analysing…' : 'Send reply'}
                  </span>
                  <span className="sr-only">Analyse client&apos;s reply</span>
                </button>
              </div>
              <p className="mt-1 text-[11.5px] text-muted">
                {tooLong
                  ? `Too long — ${remainingChars.toLocaleString('en-GB')} characters left.`
                  : `${remainingChars.toLocaleString('en-GB')} chars left · Ctrl+Enter to send`}
              </p>
            </form>
          </div>
        </section>

        {/* Right: Clean Tinted Inspector Rail (Live Scope | Ask RAG) */}
        <aside aria-label="Project assistant sidebar" className="bg-slate-50/70 p-5">
          <div className="space-y-5 min-[1020px]:sticky min-[1020px]:top-20">
            {/* 2-Tab Rail Switcher */}
            <div
              className="grid grid-cols-2 gap-1 rounded-xl border border-slate-200/90 bg-white p-1 shadow-2xs"
              role="tablist"
              aria-label="Sidebar view"
            >
              <button
                type="button"
                role="tab"
                aria-selected={railTab === 'scope'}
                onClick={() => setRailTab('scope')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-[13px] font-bold transition-all ${
                  railTab === 'scope'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                <FileCheck2 size={14} aria-hidden />
                Live Scope
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={railTab === 'rag'}
                onClick={() => setRailTab('rag')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-[13px] font-bold transition-all ${
                  railTab === 'rag'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                <Database size={14} aria-hidden />
                Ask RAG
                {ragMatches.length > 0 && (
                  <span
                    className={`rounded-full px-1.5 text-[10.5px] font-extrabold ${
                      railTab === 'rag'
                        ? 'bg-white/20 text-white'
                        : 'bg-blue-100 text-blue-700'
                    }`}
                  >
                    {ragMatches.length}
                  </span>
                )}
              </button>
            </div>

            {railTab === 'scope' ? (
              <div className="space-y-5">
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <p className="text-[11.5px] font-bold tracking-wider text-confirmed uppercase">
                      Confirmed ({confirmedLive.length})
                    </p>
                    <Link to={`/p/${project.id}/brief`} className="btn-text text-[12px]">
                      Full brief →
                    </Link>
                  </div>
                  {confirmedLive.length > 0 ? (
                    <ul className="space-y-1.5 text-[13px]">
                      {confirmedLive.map((item) => (
                        <li
                          key={item.id}
                          className="flex items-start gap-2 rounded-lg border border-confirmed/15 bg-confirmed-bg/60 px-2.5 py-2"
                        >
                          <Check
                            size={13.5}
                            className="mt-0.5 flex-none text-confirmed"
                            aria-hidden
                          />
                          <span className="min-w-0 flex-1 text-ink">
                            {item.user_text ?? item.statement}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="rounded-xl border border-dashed border-line bg-canvas/60 p-3 text-[13px] text-muted">
                      Nothing confirmed yet — once the client replies, quote-locked facts appear
                      here.
                    </p>
                  )}
                </div>

                <div>
                  <p className="mb-2 text-[11.5px] font-bold tracking-wider text-unclear uppercase">
                    Still unclear ({unclearLive.length})
                  </p>
                  {unclearLive.length > 0 ? (
                    <ul className="space-y-1.5 text-[13px]">
                      {unclearLive.map((item) => (
                        <li
                          key={item.id}
                          className="rounded-lg border border-unclear/15 bg-unclear-bg/65 px-2.5 py-2 text-ink/90"
                        >
                          {item.user_text ?? item.statement}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-[13px] text-muted">No unclear lines right now!</p>
                  )}
                </div>

                <div className="flex gap-2 border-t border-slate-200/80 pt-4">
                  <Link to={`/p/${project.id}/brief`} className="btn-primary flex-1 py-2 text-[13px]">
                    Open Brief
                    <ArrowRight size={14} aria-hidden />
                  </Link>
                  <Link
                    to={`/p/${project.id}/review`}
                    className="btn-secondary flex-1 py-2 text-[13px]"
                  >
                    Review quotes
                  </Link>
                </div>
              </div>
            ) : (
              <div className="space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-semibold text-muted">
                    Search studio docs &amp; past briefs
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold transition-colors ${
                        ragMode === 'fast'
                          ? 'bg-confirmed text-white'
                          : 'border border-line bg-canvas text-muted hover:text-ink'
                      }`}
                      onClick={() => setRagMode((m) => (m === 'ai' ? 'fast' : 'ai'))}
                    >
                      {ragMode === 'fast' ? '$0 Fast' : 'AI 20B'}
                    </button>
                    <Link to="/rag" className="btn-text text-[12px]">
                      Docs →
                    </Link>
                  </div>
                </div>

                <form
                  className="flex items-center gap-1.5"
                  onSubmit={(event) => {
                    event.preventDefault()
                    const q = ragQuestion.trim()
                    if (q.length >= 2 && !askRagMutation.isPending) askRagMutation.mutate(q)
                  }}
                >
                  <label htmlFor="chat-rag-input" className="sr-only">
                    Ask your Knowledge Base
                  </label>
                  <input
                    id="chat-rag-input"
                    className="field py-2 text-[13px]"
                    placeholder="Ask pricing, policy, past projects..."
                    value={ragQuestion}
                    onChange={(e) => setRagQuestion(e.target.value)}
                  />
                  <button
                    type="submit"
                    aria-label="Ask Knowledge Base"
                    className="btn-primary h-9.5 flex-none px-3 py-1"
                    disabled={ragQuestion.trim().length < 2 || askRagMutation.isPending}
                  >
                    <Search size={14} aria-hidden />
                  </button>
                </form>

                {askRagMutation.data && (
                  <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-3 text-[13px]">
                    {(askRagMutation.data.cached || !askRagMutation.data.used_llm) &&
                      askRagMutation.data.grounded && (
                        <span className="mb-1.5 inline-block rounded-full bg-confirmed-bg px-2 py-0.5 text-[10.5px] font-bold text-confirmed uppercase">
                          {askRagMutation.data.cached ? 'Cached ($0)' : 'Fast Search ($0)'}
                        </span>
                      )}
                    <p className="leading-relaxed whitespace-pre-wrap text-ink">
                      {askRagMutation.data.answer}
                    </p>
                    {askRagMutation.data.suggested_client_reply && (
                      <button
                        type="button"
                        className="btn-chip mt-2 py-0.5 text-[11.5px]"
                        onClick={() =>
                          void copy(
                            'Suggested reply',
                            async () => askRagMutation.data?.suggested_client_reply ?? '',
                          )
                        }
                      >
                        <Copy size={11} aria-hidden />
                        Copy suggested reply
                      </button>
                    )}
                    {askRagMutation.data.citations.length > 0 && (
                      <p className="mt-2 text-[11.5px] font-semibold text-muted">
                        Sources:{' '}
                        {askRagMutation.data.citations.map((c) => c.document_title).join(', ')}
                      </p>
                    )}
                  </div>
                )}

                {ragMatches.length > 0 ? (
                  <div className="space-y-2">
                    <p className="text-[11px] font-bold tracking-wider text-muted uppercase">
                      Relevant passages
                    </p>
                    {ragMatches.slice(0, 3).map((hit) => (
                      <div
                        key={hit.chunk_id}
                        className="rounded-xl border border-line bg-canvas/70 p-2.5 text-[12.5px]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-bold text-primary-dark">
                            {hit.document_title}
                          </span>
                          <span className="flex-none text-[11px] font-bold text-muted">
                            {Math.round(hit.score * 100)}%
                          </span>
                        </div>
                        <p className="mt-1 line-clamp-2 text-ink/80">{hit.excerpt}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="rounded-xl border border-dashed border-line bg-canvas/60 p-3 text-[13px] text-muted">
                    Add pricing sheets or FAQs in{' '}
                    <Link to="/rag" className="btn-text text-[13px]">
                      Knowledge Base
                    </Link>{' '}
                    to retrieve grounded passages right inside chat.
                  </p>
                )}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  )
}
