import { useQuery } from '@tanstack/react-query'
import { ArrowRight, Copy, MessageCircle, Send } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { api } from '../../api/client'
import { errorMessage } from '../../api/errors'
import { useChange, useProject } from '../../api/queries'
import type { ProjectDetail, QuestionView } from '../../api/types'
import { BuddyTip } from '../../components/BuddyTip'
import { EditText } from '../../components/EditText'
import { Tick } from '../../components/Tick'
import { useAnnounce, useCopy } from '../../components/toastContext'

export function QuestionsPage() {
  const { id = '' } = useParams()
  const { data } = useProject(id)
  return data ? <Questions project={data} /> : null
}

function buildFriendlyMessage(selected: QuestionView[], hasReply: boolean): string {
  if (selected.length === 0) return 'Tick at least one question to build your message.'
  const lines = selected.map((q, index) => `${index + 1}. ${q.user_text ?? q.text}`).join('\n')
  if (hasReply) {
    return [
      'Hey! Thanks a lot for getting back to me — super helpful.',
      '',
      'Based on your reply, just a couple more quick things so we can lock everything in:',
      '',
      lines,
      '',
      'No rush at all — reply whenever you get a minute!',
    ].join('\n')
  }
  return [
    'Hey! Thanks for sharing the details — super excited to get started on this.',
    '',
    'Before I lock in the plan, could you quickly clarify a few things?',
    '',
    lines,
    '',
    'No rush at all — reply whenever you get a minute!',
  ].join('\n')
}

function Questions({ project }: { project: ProjectDetail }) {
  const [ranking, setRanking] = useState(false)
  const [style, setStyle] = useState<'friendly' | 'formal'>('friendly')
  const copy = useCopy()
  const questions = [...project.questions].sort((a, b) => a.rank - b.rank)
  const first = questions.filter((q) => q.bucket === 'ask_first')
  const later = questions.filter((q) => q.bucket === 'ask_later')
  const selected = questions.filter((q) => q.included)
  const none = selected.length === 0

  const preview = useQuery({
    queryKey: ['export', project.id, 'questions', 'text'],
    queryFn: () => api.export(project.id, 'questions', 'text'),
  })

  const hasReply = project.request_text.includes('--- Client reply ---')
  const friendlyText = buildFriendlyMessage(selected, hasReply)
  const previewText =
    style === 'friendly'
      ? friendlyText
      : (preview.data?.content ??
        (preview.isError ? errorMessage(preview.error) : 'Preparing the message…'))

  const copyQuestions = () =>
    copy('Questions', async () =>
      style === 'friendly'
        ? friendlyText
        : (await api.export(project.id, 'questions', 'text')).content,
    )

  if (questions.length === 0) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        <BuddyTip tone="good">
          nothing left to ask the client! Every key point is already settled.
        </BuddyTip>
      </div>
    )
  }

  const list = (items: QuestionView[]) => (
    <ol className="stagger-list">
      {items.map((q) => (
        <QuestionRow key={q.id} projectId={project.id} question={q} showScore={ranking} />
      ))}
    </ol>
  )

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
      <div className="mb-6">
        <BuddyTip>
          here&apos;s what you can ask the client next — biggest blockers on top with priority
          scores. Tick the ones you want, pick Friendly chat or Formal, and hit Copy!
        </BuddyTip>
      </div>

      <div className="gap-7 min-[1100px]:grid min-[1100px]:grid-cols-[minmax(0,56fr)_minmax(0,44fr)]">
        <div>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2>Ask first</h2>
            <button
              type="button"
              className="btn-text text-[13.5px]"
              aria-expanded={ranking}
              onClick={() => setRanking(!ranking)}
            >
              How is this ranked?
            </button>
          </div>
          {ranking && (
            <p className="card mb-4 p-4 text-[14px] text-muted">
              Score = 3 × importance + 2 × decisions waiting on it (up to 4) + bonus. The bonus is 4
              for a contradiction or schedule risk and 2 for other unclear items. Higher scores come
              first: Ask first holds at most five, with at most two from the same section.
            </p>
          )}
          {first.length ? list(first) : <p className="text-muted">Nothing needs asking first.</p>}
          {later.length > 0 && (
            <details className="mt-6">
              <summary className="tap py-2 text-[17px] font-bold">
                Ask later ({later.length})
              </summary>
              <div className="mt-2">{list(later)}</div>
            </details>
          )}
        </div>

        <section aria-labelledby="preview-title" className="mt-8 min-[1100px]:mt-0">
          <div className="card-dark min-[1100px]:sticky min-[1100px]:top-6 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rail-border px-5 py-4">
              <h2 id="preview-title" className="flex items-center gap-2 text-white">
                <MessageCircle size={18} className="text-indigo-400" aria-hidden />
                Message to client
              </h2>
              <div
                className="inline-flex rounded-full border border-rail-border bg-rail-soft p-0.5 text-[12px] font-bold"
                role="group"
                aria-label="Message tone"
              >
                <button
                  type="button"
                  className={`rounded-full px-3 py-1 transition-colors ${
                    style === 'friendly'
                      ? 'bg-primary text-white shadow-sm'
                      : 'text-slate-300 hover:text-white'
                  }`}
                  onClick={() => setStyle('friendly')}
                >
                  Friendly chat
                </button>
                <button
                  type="button"
                  className={`rounded-full px-3 py-1 transition-colors ${
                    style === 'formal'
                      ? 'bg-primary text-white shadow-sm'
                      : 'text-slate-300 hover:text-white'
                  }`}
                  onClick={() => setStyle('formal')}
                >
                  Formal
                </button>
              </div>
            </div>

            <div className="p-5">
              <div className="max-h-[55vh] overflow-y-auto rounded-2xl border border-rail-border bg-rail-soft/80 p-4 text-[14.5px] leading-relaxed whitespace-pre-wrap text-slate-100">
                {previewText}
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-3">
                <button type="button" className="btn-primary" disabled={none} onClick={copyQuestions}>
                  <Send size={15} aria-hidden />
                  Copy questions
                </button>
                <Link
                  to={`/p/${project.id}/reply`}
                  className="group inline-flex items-center gap-2 rounded-xl border border-rail-border bg-rail-soft px-4 py-2.5 text-[14px] font-semibold text-white transition-all hover:border-indigo-400 hover:bg-indigo-500/20"
                >
                  Got the client&apos;s reply?
                  <ArrowRight
                    size={15}
                    className="transition-transform duration-200 group-hover:translate-x-0.5"
                    aria-hidden
                  />
                </Link>
                {none && <span className="text-[13.5px] text-slate-400">Tick at least one question.</span>}
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}

function QuestionRow({
  projectId,
  question,
  showScore,
}: {
  projectId: string
  question: QuestionView
  showScore: boolean
}) {
  const [editing, setEditing] = useState(false)
  const change = useChange(projectId)
  const announce = useAnnounce()
  const copy = useCopy()
  const text = question.user_text ?? question.text
  const { importance, waiting, bonus } = question.score_parts
  const scorePct = Math.min(100, Math.round((question.score / 27) * 100))

  const update = (body: Parameters<typeof api.updateQuestion>[1]) =>
    change.mutateAsync(() => api.updateQuestion(question.id, body))

  return (
    <li className="row flex gap-3.5">
      <Tick
        checked={question.included}
        label={`Include: ${text}`}
        onChange={(included) => update({ included })}
      />
      <div className="min-w-0 flex-1">
        {editing ? (
          <EditText
            label="Question"
            initial={text}
            current={text}
            version={0}
            onSave={(next) => update({ user_text: next === question.text ? null : next })}
            onClose={() => setEditing(false)}
          />
        ) : (
          <p className="text-[15.5px] font-bold leading-snug text-ink">
            <span className="mr-2 inline-flex h-6 w-6 items-center justify-center rounded-lg bg-rail text-[12px] font-extrabold text-white">
              {question.rank}
            </span>
            {text}
          </p>
        )}
        <p className="mt-1.5 text-[14px] text-muted">{question.reason}</p>

        {/* Visual Priority Meter */}
        <div className="mt-2.5 flex items-center gap-3">
          <div className="h-1.5 w-28 overflow-hidden rounded-full bg-canvas">
            <div
              className="h-full rounded-full bg-gradient-to-r from-primary to-accent"
              style={{ width: `${scorePct}%` }}
            />
          </div>
          <span className="text-[12px] font-bold text-muted tabular-nums">
            Priority {question.score}
          </span>
          {question.graph_path.length > 0 && (
            <span className="truncate text-[12px] text-muted">
              · {question.graph_path.join(' › ')}
            </span>
          )}
        </div>

        {showScore && (
          <p className="mt-1.5 inline-block rounded-lg bg-canvas px-2.5 py-0.5 text-[12.5px] font-semibold text-ink">
            Score {question.score} = 3 × {importance} + 2 × {Math.min(waiting, 4)} + {bonus}
          </p>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line/70 pt-2.5 text-[14px]">
          <button
            type="button"
            className="btn-chip py-0.5 text-[12.5px]"
            onClick={() => void copy('Question', async () => text)}
          >
            <Copy size={12.5} aria-hidden />
            Copy this
          </button>
          <button type="button" className="btn-text" onClick={() => setEditing(true)}>
            Edit<span className="sr-only"> question {question.rank}</span>
          </button>
          {question.user_text !== null && (
            <>
              <span className="self-center text-[13px] text-muted">Edited by you</span>
              <button
                type="button"
                className="btn-text"
                onClick={() =>
                  update({ user_text: null }).then(
                    () => announce('Original restored'),
                    (error) => announce(`Not saved. ${errorMessage(error)}`),
                  )
                }
              >
                Restore original
              </button>
            </>
          )}
        </div>
      </div>
    </li>
  )
}
