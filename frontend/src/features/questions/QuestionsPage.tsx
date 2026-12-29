import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useParams } from 'react-router'
import { api } from '../../api/client'
import { errorMessage } from '../../api/errors'
import { useChange, useProject } from '../../api/queries'
import type { ProjectDetail, QuestionView } from '../../api/types'
import { EditText } from '../../components/EditText'
import { Tick } from '../../components/Tick'
import { useAnnounce, useCopy } from '../../components/toastContext'

export function QuestionsPage() {
  const { id = '' } = useParams()
  const { data } = useProject(id)
  return data ? <Questions project={data} /> : null
}

function Questions({ project }: { project: ProjectDetail }) {
  const [ranking, setRanking] = useState(false)
  const copy = useCopy()
  const questions = [...project.questions].sort((a, b) => a.rank - b.rank)
  const first = questions.filter((q) => q.bucket === 'ask_first')
  const later = questions.filter((q) => q.bucket === 'ask_later')
  const none = !questions.some((q) => q.included)

  const preview = useQuery({
    queryKey: ['export', project.id, 'questions', 'text'],
    queryFn: () => api.export(project.id, 'questions', 'text'),
  })

  const copyQuestions = () =>
    copy('Questions', async () => (await api.export(project.id, 'questions', 'text')).content)

  if (questions.length === 0) {
    return <p className="px-4 py-8 text-muted sm:px-6">There are no open questions.</p>
  }

  const list = (items: QuestionView[]) => (
    <ol>
      {items.map((q) => (
        <QuestionRow key={q.id} projectId={project.id} question={q} showScore={ranking} />
      ))}
    </ol>
  )

  return (
    <div className="mx-auto max-w-[1440px] gap-8 px-4 py-6 sm:px-6 min-[1100px]:grid min-[1100px]:grid-cols-[minmax(0,58fr)_minmax(0,42fr)]">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2>Ask first</h2>
          <button
            type="button"
            className="btn-text"
            aria-expanded={ranking}
            onClick={() => setRanking(!ranking)}
          >
            How is this ranked?
          </button>
        </div>
        {ranking && (
          <p className="mb-3 rounded-lg border border-line bg-surface p-3">
            Score = 3 × importance + 2 × decisions waiting on it (up to 4) + bonus. The bonus is 4
            for a contradiction or schedule risk and 2 for other unclear items. Higher scores come
            first: Ask first holds at most five, with at most two from the same section.
          </p>
        )}
        {first.length ? list(first) : <p className="text-muted">Nothing needs asking first.</p>}
        {later.length > 0 && (
          <details className="mt-6">
            <summary className="tap py-2 text-[17px] font-semibold">
              Ask later ({later.length})
            </summary>
            {list(later)}
          </details>
        )}
      </div>

      <section aria-labelledby="preview-title" className="mt-8 min-[1100px]:mt-0">
        <div className="min-[1100px]:sticky min-[1100px]:top-6">
          <h2 id="preview-title" className="mb-3">
            Message to client
          </h2>
          <div className="max-h-[60vh] overflow-y-auto rounded-lg border border-line bg-surface p-5 whitespace-pre-wrap">
            {preview.data?.content ??
              (preview.isError ? errorMessage(preview.error) : 'Preparing the message…')}
          </div>
          <div className="sticky bottom-0 -mx-4 mt-3 border-t border-line bg-canvas px-4 py-3 sm:static sm:mx-0 sm:border-0 sm:px-0">
            <button type="button" className="btn-primary" disabled={none} onClick={copyQuestions}>
              Copy questions
            </button>
            {none && <span className="ml-3 text-muted">Tick at least one question.</span>}
          </div>
        </div>
      </section>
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
  const text = question.user_text ?? question.text
  const { importance, waiting, bonus } = question.score_parts

  const update = (body: Parameters<typeof api.updateQuestion>[1]) =>
    change.mutateAsync(() => api.updateQuestion(question.id, body))

  return (
    <li className="row flex gap-3">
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
          <p className="font-semibold">
            {question.rank}. {text}
          </p>
        )}
        <p className="text-[14px] text-muted">{question.reason}</p>
        {question.graph_path.length > 0 && (
          <p className="text-[13px] text-muted">{question.graph_path.join(' › ')}</p>
        )}
        {showScore && (
          <p className="text-[13px]">
            Score {question.score} = 3 × {importance} + 2 × {Math.min(waiting, 4)} + {bonus}
          </p>
        )}
        <div className="flex flex-wrap gap-x-5">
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
