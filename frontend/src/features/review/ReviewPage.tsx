import { Plus } from 'lucide-react'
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

type ViewFilter = 'board' | 'answer' | 'confirmed' | 'missing'

export function Review({ project }: { project: ProjectDetail }) {
  const wide = useMediaQuery('(min-width: 1100px)')
  const actions = useItemActions(project.id)
  const [selection, setSelection] = useState<{ id: string; from: 'text' | 'list' } | null>(null)
  const [showRequest, setShowRequest] = useState(false)
  const [showAll, setShowAll] = useState(false)
  const [view, setView] = useState<ViewFilter>('board')
  const [open, setOpen] = useState<Open>(null)

  useEffect(() => {
    if (!selection) return
    const target =
      selection.from === 'list'
        ? document.querySelector(`[data-items~="${CSS.escape(selection.id)}"]`)
        : document.querySelector(`[data-row="${CSS.escape(selection.id)}"]`)
    target?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' })
  }, [selection])

  const selected = selection?.id ?? null
  const find = (itemId: string) => {
    setShowRequest(true)
    setSelection({ id: itemId, from: 'list' })
  }
  const pick = (itemIds: string[]) => {
    setView('board')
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

  const openCount = conflicts.length + vague.length
  const isBoard = view === 'board'

  // Smart Adaptive Board: never waste 66% of the viewport on empty stub columns!
  const hasAnswer = openCount > 0
  const hasConfirmed = confirmed.length > 0
  const hasMissing = shownMissing.length > 0
  const activeCount = [hasAnswer, hasConfirmed, hasMissing].filter(Boolean).length

  const showAnswerLane = view === 'answer' || (isBoard && (hasAnswer || activeCount === 0))
  const showConfirmedLane = view === 'confirmed' || (isBoard && hasConfirmed)
  const showMissingLane = view === 'missing' || (isBoard && hasMissing)

  const singleFullWidth = !isBoard || activeCount <= 1
  const twoColBoard = isBoard && activeCount === 2

  const boardGridClass = !isBoard
    ? 'space-y-4'
    : activeCount === 3
      ? 'stagger-grid grid items-start gap-6 lg:grid-cols-3'
      : activeCount === 2
        ? hasMissing && !hasConfirmed
          ? 'stagger-grid grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.65fr)]'
          : hasMissing && !hasAnswer
            ? 'stagger-grid grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.65fr)]'
            : 'stagger-grid grid items-start gap-6 lg:grid-cols-2'
        : 'space-y-4'

  const listGridClass = (isPrimaryWideMissing = false) => {
    if (singleFullWidth) return 'stagger-list grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3'
    if (twoColBoard && isPrimaryWideMissing) return 'stagger-list grid gap-3.5 xl:grid-cols-2'
    return 'stagger-list space-y-3'
  }

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-5 sm:px-6">
      {/* CLEAN TOP CLIENT MESSAGE STRIP */}
      <section
        aria-labelledby="request-title"
        className="animate-card-enter mb-5 overflow-hidden rounded-2xl border border-slate-200/80 bg-white/95 shadow-2xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-2.5">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <h2
              id="request-title"
              className="text-[11.5px] font-bold tracking-wider text-slate-400 uppercase"
            >
              Client message
            </h2>
            <div className="hidden items-center gap-3 text-[11.5px] font-medium text-slate-500 sm:flex">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-sm bg-emerald-400" aria-hidden />
                Confirmed
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-sm bg-amber-400" aria-hidden />
                Unclear
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-sm bg-violet-400" aria-hidden />
                Conflict
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!wide && (
              <button
                type="button"
                className="btn-chip py-1 text-[12px]"
                aria-expanded={showRequest}
                onClick={() => setShowRequest(!showRequest)}
              >
                {showRequest ? 'Hide the full request' : 'Show the full request'}
              </button>
            )}
            <button
              type="button"
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200/90 bg-slate-50/80 px-3 py-1 text-[12px] font-semibold text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50/60 hover:text-blue-700"
              onClick={() => setOpen({ kind: 'add' })}
            >
              <Plus size={13} aria-hidden />
              Add something the client told you
            </button>
          </div>
        </div>

        {(wide || showRequest) && <div className="px-5 py-4">{requestText}</div>}
      </section>

      {/* QUIET COLUMN FOCUS FILTER + COMPACT EMPTY-LANE SHORTCUTS */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div
          className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-slate-200/55 p-1"
          role="group"
          aria-label="Board view"
        >
          {[
            { id: 'board' as const, label: 'All items', count: openCount + confirmed.length + missing.length },
            { id: 'answer' as const, label: 'Needs answer', count: openCount },
            { id: 'confirmed' as const, label: 'Confirmed', count: confirmed.length },
            { id: 'missing' as const, label: 'Missing', count: missing.length },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`cursor-pointer rounded-lg px-3 py-1 text-[12.5px] font-semibold transition-all ${
                view === tab.id
                  ? 'bg-white text-slate-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
              onClick={() => setView(tab.id)}
            >
              {tab.label}{' '}
              <span className="ml-0.5 text-[11.5px] font-medium text-slate-400 tabular-nums">
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        {/* When 1 or 2 columns are empty in board view, show a sleek quiet summary instead of empty stub columns */}
        {isBoard && activeCount > 0 && activeCount < 3 && (
          <div className="flex flex-wrap items-center gap-2 text-[12px] text-slate-500">
            {!hasAnswer && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white/80 px-2.5 py-1">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-400" aria-hidden />
                0 unclear or conflicting
              </span>
            )}
            {!hasConfirmed && (
              <button
                type="button"
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-emerald-200/80 bg-emerald-50/70 px-3 py-1 font-semibold text-emerald-700 transition-colors hover:bg-emerald-100/70"
                onClick={() => setOpen({ kind: 'add' })}
              >
                <Plus size={12} aria-hidden />
                0 confirmed · Add confirmed line
              </button>
            )}
          </div>
        )}
      </div>

      {/* SMART ADAPTIVE KANBAN / CARD GRID BOARD */}
      <div className={boardGridClass}>
        {/* COLUMN 1: NEEDS AN ANSWER */}
        {showAnswerLane && (
          <section aria-labelledby="answer-title" className="rounded-2xl bg-slate-100/65 p-3.5">
            <div className="mb-3 flex items-center justify-between gap-2 px-1">
              <h2
                id="answer-title"
                className="flex items-center gap-2 text-[13.5px] font-bold text-slate-800"
              >
                <span className="h-2 w-2 rounded-full bg-amber-500" aria-hidden />
                Needs an answer
              </h2>
              <span className="rounded-full bg-white px-2 py-0.5 text-[11.5px] font-bold text-slate-600 shadow-2xs tabular-nums">
                {openCount}
              </span>
            </div>

            {conflicts.length > 0 && (
              <ul className="stagger-list mb-3 space-y-3">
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
              <ul className={listGridClass(false)}>
                {vague.map((item) => (
                  <UnclearRow
                    key={item.id}
                    item={item}
                    question={questionFor.get(item.id)}
                    selected={selected === item.id}
                    onConfirm={confirm}
                    {...row}
                  />
                ))}
              </ul>
            ) : (
              conflicts.length === 0 && (
                <div className="rounded-xl bg-white/80 p-5 text-center text-[13px] text-slate-500">
                  Nothing unclear or conflicting found.
                </div>
              )
            )}
          </section>
        )}

        {/* COLUMN 2: CONFIRMED */}
        {showConfirmedLane && (
          <section aria-labelledby="confirmed-title" className="rounded-2xl bg-slate-100/65 p-3.5">
            <div className="mb-3 flex items-center justify-between gap-2 px-1">
              <h2
                id="confirmed-title"
                className="flex items-center gap-2 text-[13.5px] font-bold text-slate-800"
              >
                <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden />
                Confirmed
              </h2>
              <span className="rounded-full bg-white px-2 py-0.5 text-[11.5px] font-bold text-slate-600 shadow-2xs tabular-nums">
                {confirmed.length}
              </span>
            </div>

            {confirmed.length > 0 ? (
              <ul className={listGridClass(false)}>
                {confirmed.map((item) => (
                  <ConfirmedRow
                    key={item.id}
                    item={item}
                    selected={selected === item.id}
                    {...row}
                  />
                ))}
              </ul>
            ) : (
              <div className="rounded-xl bg-white/80 p-5 text-center text-[13px] text-slate-500">
                Nothing firm enough to confirm yet.
              </div>
            )}

            <button
              type="button"
              className="mt-3 flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-300/90 bg-white/60 py-2 text-[12.5px] font-semibold text-slate-600 transition-colors hover:border-emerald-400 hover:bg-white hover:text-emerald-700"
              onClick={() => setOpen({ kind: 'add' })}
            >
              <Plus size={13.5} aria-hidden />
              Add confirmed line
            </button>
          </section>
        )}

        {/* COLUMN 3: MISSING */}
        {showMissingLane && (
          <section aria-labelledby="missing-title" className="rounded-2xl bg-slate-100/65 p-3.5">
            <div className="mb-3 flex items-center justify-between gap-2 px-1">
              <h2
                id="missing-title"
                className="flex items-center gap-2 text-[13.5px] font-bold text-slate-800"
              >
                <span className="h-2 w-2 rounded-full bg-rose-400" aria-hidden />
                {limited ? 'Not analysed' : 'Missing'}
              </h2>
              <span className="rounded-full bg-white px-2 py-0.5 text-[11.5px] font-bold text-slate-600 shadow-2xs tabular-nums">
                {missing.length}
              </span>
            </div>

            {shownMissing.length > 0 ? (
              <ul className={listGridClass(true)}>
                {shownMissing.map((item) => (
                  <MissingRow
                    key={item.id}
                    item={item}
                    question={questionFor.get(item.id)}
                    selected={selected === item.id}
                    onConfirm={confirm}
                    {...row}
                  />
                ))}
              </ul>
            ) : (
              <div className="rounded-xl bg-white/80 p-5 text-center text-[13px] text-slate-500">
                No missing decisions to show.
              </div>
            )}

            {minor > 0 && major.length > 0 && (
              <button
                type="button"
                className="mt-3 flex w-full cursor-pointer items-center justify-center rounded-xl bg-white/80 py-2 text-[12.5px] font-semibold text-slate-600 shadow-2xs transition-colors hover:bg-white hover:text-blue-700"
                aria-expanded={showAll}
                onClick={() => setShowAll(!showAll)}
              >
                {showAll
                  ? 'Hide smaller decisions'
                  : `Show ${minor} smaller ${minor === 1 ? 'decision' : 'decisions'}`}
              </button>
            )}
          </section>
        )}
      </div>

      {/* Blocked & Dismissed Drawers Below Board */}
      <div className="mt-6 space-y-4">
        <BlockedPanel claims={project.blocked_claims} />

        {dismissed.length > 0 && (
          <details className="card p-4">
            <summary className="tap text-[13.5px] font-semibold text-slate-700">
              Dismissed ({dismissed.length})
            </summary>
            <ul className="mt-3 divide-y divide-slate-200/80">
              {dismissed.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-3 py-2.5 text-[13.5px]"
                >
                  <span className="text-slate-600">{item.user_text ?? item.statement}</span>
                  <button
                    type="button"
                    className="btn-text text-[13px]"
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
