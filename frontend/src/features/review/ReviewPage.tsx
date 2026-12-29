import { useEffect, useState } from 'react'
import { useParams } from 'react-router'
import { useProject } from '../../api/queries'
import type { ProjectDetail } from '../../api/types'
import { useMediaQuery } from '../../lib/useMediaQuery'
import { useItemActions } from '../project/useItemActions'
import { BlockedPanel } from './BlockedPanel'
import { AddItemDialog, ConfirmDialog, ConflictDialog } from './dialogs'
import { marksFor } from './marks'
import { RequestText } from './RequestText'
import { ConfirmedRow, ConflictPanel, MissingRow, UnclearRow } from './rows'

export function ReviewPage() {
  const { id = '' } = useParams()
  const { data } = useProject(id)
  return data ? <Review project={data} /> : null
}

type Open =
  | { kind: 'confirm'; itemId: string }
  | { kind: 'conflict'; conflictId: string }
  | { kind: 'add' }
  | null

export function Review({ project }: { project: ProjectDetail }) {
  const wide = useMediaQuery('(min-width: 1100px)')
  const actions = useItemActions(project.id)
  const [selection, setSelection] = useState<{ id: string; from: 'text' | 'list' } | null>(null)
  const [showRequest, setShowRequest] = useState(false)
  const [showAll, setShowAll] = useState(false)
  const [open, setOpen] = useState<Open>(null)

  useEffect(() => {
    if (!selection) return
    const target =
      selection.from === 'list'
        ? document.querySelector(`[data-items~="${CSS.escape(selection.id)}"]`)
        : document.querySelector(`[data-row="${CSS.escape(selection.id)}"]`)
    target?.scrollIntoView?.({ block: 'nearest' })
  }, [selection])

  const selected = selection?.id ?? null
  const find = (itemId: string) => {
    setShowRequest(true)
    setSelection({ id: itemId, from: 'list' })
  }
  const pick = (itemIds: string[]) => {
    // Selecting the same words again moves to the next item that uses them.
    const next = itemIds[(itemIds.indexOf(selected ?? '') + 1) % itemIds.length]!
    setSelection({ id: next, from: 'text' })
  }
  const row = { actions, onFind: find }
  const confirm = (itemId: string) => setOpen({ kind: 'confirm', itemId })

  const confirmed = project.confirmed.filter((i) => !i.dismissed)
  const unclear = project.unclear.filter((i) => !i.dismissed)
  const missing = project.missing
    .filter((i) => !i.dismissed)
    .sort((a, b) => b.importance - a.importance)
  const conflicts = project.conflicts.flatMap((conflict) => {
    const item = unclear.find((i) => i.id === conflict.item_id)
    return item ? [{ conflict, item }] : []
  })
  const inConflict = new Set(conflicts.map((c) => c.item.id))
  const questionFor = new Map(project.questions.map((q) => [q.item_id, q.user_text ?? q.text]))
  const vague = unclear.filter((i) => !inConflict.has(i.id))
  const major = missing.filter((i) => i.importance >= 4)
  const minor = missing.length - major.length
  const shownMissing = showAll || major.length === 0 ? missing : major
  const dismissed = [...project.confirmed, ...project.unclear, ...project.missing].filter(
    (i) => i.dismissed,
  )
  const limited = project.run.state === 'done_limited'

  const confirmTarget =
    open?.kind === 'confirm'
      ? [...project.unclear, ...project.missing].find((i) => i.id === open.itemId)
      : undefined
  const conflictTarget =
    open?.kind === 'conflict'
      ? project.conflicts.find((c) => c.id === open.conflictId)
      : undefined

  const requestText = (
    <RequestText
      text={project.request_text}
      ranges={marksFor(project)}
      selected={selected}
      onSelect={pick}
    />
  )

  return (
    <div className="mx-auto max-w-[1440px] min-[1100px]:grid min-[1100px]:grid-cols-[minmax(0,42fr)_minmax(0,58fr)]">
      {wide ? (
        <section aria-labelledby="request-title" className="border-r border-line p-8">
          <div className="sticky top-6 max-h-[calc(100vh-48px)] overflow-y-auto rounded-lg border border-line bg-surface p-8">
            <h2 id="request-title" className="mb-3">
              The request
            </h2>
            {requestText}
          </div>
        </section>
      ) : (
        <div className="px-4 pt-4 sm:px-6">
          <button
            type="button"
            className="btn-secondary"
            aria-expanded={showRequest}
            onClick={() => setShowRequest(!showRequest)}
          >
            {showRequest ? 'Hide the full request' : 'Show the full request'}
          </button>
          {showRequest && (
            <div className="mt-3 rounded-lg border border-line bg-surface p-5">{requestText}</div>
          )}
        </div>
      )}

      <div className="space-y-10 px-4 py-6 sm:px-6 min-[1100px]:p-8">
        <section aria-labelledby="answer-title">
          <h2 id="answer-title" className="mb-3">
            Needs an answer
          </h2>
          {conflicts.length > 0 && (
            <ul>
              {conflicts.map(({ conflict, item }, index) => (
                <ConflictPanel
                  key={conflict.id}
                  item={item}
                  conflict={conflict}
                  question={questionFor.get(item.id)}
                  primary={index === 0}
                  selected={selected === item.id}
                  onSettle={(conflictId) => setOpen({ kind: 'conflict', conflictId })}
                  {...row}
                />
              ))}
            </ul>
          )}
          {vague.length > 0 ? (
            <ul>
              {vague.map((item) => (
                <UnclearRow
                  key={item.id}
                  item={item}
                  selected={selected === item.id}
                  onConfirm={confirm}
                  {...row}
                />
              ))}
            </ul>
          ) : (
            conflicts.length === 0 && (
              <p className="text-muted">Nothing unclear or conflicting was found.</p>
            )
          )}
        </section>

        <section aria-labelledby="confirmed-title">
          <h2 id="confirmed-title" className="mb-3">
            Confirmed
          </h2>
          {confirmed.length > 0 ? (
            <ul>
              {confirmed.map((item) => (
                <ConfirmedRow key={item.id} item={item} selected={selected === item.id} {...row} />
              ))}
            </ul>
          ) : (
            <p className="text-muted">
              Nothing in this message is firm enough to confirm. Start with the questions.
            </p>
          )}
        </section>

        <section aria-labelledby="missing-title">
          <h2 id="missing-title" className="mb-3">
            {limited ? 'Not analysed: check whether the client covered these' : 'Missing'}
          </h2>
          {shownMissing.length > 0 && (
            <p className="mb-3 text-[14px] text-muted">
              Suggestions from our checklist for this kind of project. The client did not ask for
              these — they are not in your scope unless you confirm them.
            </p>
          )}
          {shownMissing.length > 0 ? (
            <ul>
              {shownMissing.map((item) => (
                <MissingRow
                  key={item.id}
                  item={item}
                  selected={selected === item.id}
                  onConfirm={confirm}
                  {...row}
                />
              ))}
            </ul>
          ) : (
            <p className="text-muted">No missing decisions to show.</p>
          )}
          {minor > 0 && major.length > 0 && (
            <button
              type="button"
              className="btn-text mt-3"
              aria-expanded={showAll}
              onClick={() => setShowAll(!showAll)}
            >
              {showAll
                ? 'Hide smaller decisions'
                : `Show ${minor} smaller ${minor === 1 ? 'decision' : 'decisions'}`}
            </button>
          )}
        </section>

        <div>
          <button type="button" className="btn-secondary" onClick={() => setOpen({ kind: 'add' })}>
            Add something the client told you
          </button>
        </div>

        <BlockedPanel claims={project.blocked_claims} />

        {dismissed.length > 0 && (
          <details>
            <summary className="tap py-2 font-semibold">Dismissed ({dismissed.length})</summary>
            <ul>
              {dismissed.map((item) => (
                <li key={item.id} className="row flex items-center justify-between gap-3">
                  <span>{item.user_text ?? item.statement}</span>
                  <button
                    type="button"
                    className="btn-text"
                    onClick={() => void actions.restore(item.id)}
                  >
                    Restore
                  </button>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>

      {confirmTarget && (
        <ConfirmDialog projectId={project.id} item={confirmTarget} onClose={() => setOpen(null)} />
      )}
      {conflictTarget && (
        <ConflictDialog
          projectId={project.id}
          conflict={conflictTarget}
          onClose={() => setOpen(null)}
        />
      )}
      {open?.kind === 'add' && (
        <AddItemDialog
          projectId={project.id}
          title="Add something the client told you"
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  )
}
