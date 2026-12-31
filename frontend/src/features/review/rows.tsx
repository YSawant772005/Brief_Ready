import { ArrowLeftRight, Copy } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import type {
  ConfirmedItem,
  ConflictView,
  Evidence,
  ItemBase,
  MissingItem,
  UnclearItem,
} from '../../api/types'
import { EditText } from '../../components/EditText'
import { useCopy } from '../../components/toastContext'
import type { ItemActions } from '../project/useItemActions'

interface RowProps<T> {
  item: T
  selected: boolean
  actions: ItemActions
  onFind: (itemId: string) => void
}

export function Quotes({ evidence, onFind }: { evidence: Evidence[]; onFind: () => void }) {
  return evidence
    .filter((e) => e.role !== 'replaced')
    .map((e) => (
      <button key={`${e.start}-${e.end}`} type="button" className="quote" onClick={onFind}>
        “{e.quote}”
      </button>
    ))
}

function DateHint({ hint }: { hint: string | null }) {
  if (!hint) return null
  return (
    <p className="mt-1.5 text-[12.5px] text-slate-500">
      Possible date: {hint} (not client&apos;s words)
    </p>
  )
}

function BuddyAskBox({ question }: { question?: string }) {
  const copy = useCopy()
  if (!question) return null
  return (
    <div className="mt-3 flex items-start justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-[12.5px]">
      <p className="min-w-0 flex-1 leading-snug text-slate-600">
        <span className="font-semibold text-blue-700">Ask: </span>
        {question}
      </p>
      <button
        type="button"
        title="Copy question"
        className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 text-[11.5px] font-semibold text-slate-500 transition-colors hover:bg-white hover:text-blue-700"
        onClick={() => void copy('Question', async () => question)}
      >
        <Copy size={11.5} aria-hidden />
        Copy
      </button>
    </div>
  )
}

/** Clean, uncluttered card body shared across Kanban cards. */
function ItemBody({
  item,
  topBadge,
  actions,
  children,
  extra,
}: {
  item: ItemBase
  topBadge?: ReactNode
  actions: ItemActions
  children?: ReactNode
  extra?: ReactNode
}) {
  const [editing, setEditing] = useState(false)
  const text = item.user_text ?? item.statement
  return (
    <>
      {topBadge && <div className="mb-2">{topBadge}</div>}
      <div className="min-w-0">
        {editing ? (
          <EditText
            label={`Wording for: ${text}`}
            initial={text}
            current={text}
            version={item.version}
            onSave={(next, version) =>
              actions.saveText(item.id, next === item.statement ? null : next, version)
            }
            onClose={() => setEditing(false)}
          />
        ) : (
          <p className="text-[14.5px] leading-snug font-semibold text-slate-900">{text}</p>
        )}
      </div>

      {item.user_text !== null && (
        <p className="mt-1 text-[12px] text-slate-400">
          Edited ·{' '}
          <button
            type="button"
            className="cursor-pointer font-semibold text-slate-500 hover:text-slate-900"
            onClick={() => void actions.restoreText(item.id)}
          >
            Restore original
          </button>
        </p>
      )}

      {children}

      <div className="mt-3 flex flex-wrap items-center gap-x-3.5 gap-y-1 border-t border-slate-100 pt-2.5 text-[12.5px]">
        {extra}
        <button
          type="button"
          className="cursor-pointer font-medium text-slate-500 transition-colors hover:text-slate-900"
          onClick={() => setEditing(true)}
        >
          Edit<span className="sr-only">: {text}</span>
        </button>
        <button
          type="button"
          className="cursor-pointer font-medium text-slate-400 transition-colors hover:text-rose-600"
          onClick={() => void actions.dismiss(item)}
        >
          Dismiss<span className="sr-only">: {text}</span>
        </button>
      </div>
    </>
  )
}

export function ConfirmedRow({ item, selected, actions, onFind }: RowProps<ConfirmedItem>) {
  const byYou = item.provenance === 'user_confirmed'
  const added = item.provenance === 'user_added'
  return (
    <li
      className={`float-card rounded-xl border border-slate-200/80 bg-white p-4 shadow-[0_2px_8px_-4px_rgba(15,23,42,0.06)] ${
        selected ? 'border-blue-500 ring-2 ring-blue-500/20' : ''
      }`}
      data-row={item.id}
      data-selected={selected}
    >
      <ItemBody
        item={item}
        actions={actions}
        extra={
          item.can_reopen && (
            <button
              type="button"
              className="cursor-pointer font-semibold text-blue-600 hover:text-blue-700"
              onClick={() => void actions.reopen(item.id)}
            >
              Undo confirmation
            </button>
          )
        }
      >
        {item.is_exclusion && (
          <p className="mt-1 text-[12.5px] font-semibold text-rose-600">Not included in scope</p>
        )}
        {(byYou || added) && (
          <p className="mt-1 text-[12.5px] text-emerald-700">
            <strong>{byYou ? 'Confirmed by you' : 'Added by you'}</strong>
            {item.confirmation_note && `: ${item.confirmation_note}`}
          </p>
        )}
        <Quotes evidence={item.evidence} onFind={() => onFind(item.id)} />
        {item.replaces_text && (
          <p className="mt-1.5 text-[12px] text-slate-400">
            Replaces: <span className="font-serif">“{item.replaces_text}”</span>
          </p>
        )}
        <DateHint hint={item.date_hint} />
      </ItemBody>
    </li>
  )
}

export function UnclearRow({
  item,
  question,
  selected,
  actions,
  onFind,
  onConfirm,
}: RowProps<UnclearItem> & { question?: string; onConfirm: (itemId: string) => void }) {
  return (
    <li
      className={`float-card rounded-xl border border-slate-200/80 bg-white p-4 shadow-[0_2px_8px_-4px_rgba(15,23,42,0.06)] ${
        selected ? 'border-blue-500 ring-2 ring-blue-500/20' : ''
      }`}
      data-row={item.id}
      data-selected={selected}
    >
      <ItemBody
        item={item}
        actions={actions}
        extra={
          <button
            type="button"
            className="cursor-pointer font-semibold text-blue-600 hover:text-blue-700"
            onClick={() => onConfirm(item.id)}
          >
            Mark as confirmed
          </button>
        }
      >
        <Quotes evidence={item.evidence} onFind={() => onFind(item.id)} />
        <p className="mt-1.5 text-[13px] leading-relaxed text-slate-500">{item.reason_text}</p>
        <DateHint hint={item.date_hint} />
        <BuddyAskBox question={question} />
      </ItemBody>
    </li>
  )
}

const NATURE_VIEW = {
  contradiction: {
    label: 'Contradiction',
    badgeClass: 'bg-violet-100 text-violet-800',
    borderClass: 'border-violet-200/90 border-l-[3px] border-l-violet-500',
    meaning: 'These two lines disagree — ask which one applies.',
  },
  possible_contradiction: {
    label: 'Possible contradiction',
    badgeClass: 'bg-amber-100 text-amber-800',
    borderClass: 'border-amber-200/90 border-l-[3px] border-l-amber-500',
    meaning: 'These pull in different directions — clarify which matters more.',
  },
  schedule_risk: {
    label: 'Schedule risk',
    badgeClass: 'bg-amber-100 text-amber-800',
    borderClass: 'border-amber-200/90 border-l-[3px] border-l-amber-500',
    meaning: 'Timing risk: one date depends on content arriving later.',
  },
}

export function ConflictPanel({
  item,
  conflict,
  question,
  primary,
  selected,
  actions,
  onFind,
  onSettle,
}: RowProps<UnclearItem> & {
  conflict: ConflictView
  question?: string
  primary: boolean
  onSettle: (conflictId: string) => void
}) {
  const view = NATURE_VIEW[conflict.nature] ?? NATURE_VIEW.possible_contradiction
  const summaryNote = conflict.explanation || view.meaning
  return (
    <li
      className={`float-card rounded-xl border bg-white p-4 shadow-[0_2px_10px_-4px_rgba(124,58,237,0.12)] ${view.borderClass} ${
        selected ? 'ring-2 ring-violet-500/35' : ''
      }`}
      data-row={item.id}
      data-selected={selected}
    >
      <ItemBody
        item={item}
        topBadge={
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${view.badgeClass}`}
          >
            <ArrowLeftRight size={11} aria-hidden />
            {view.label}
          </span>
        }
        actions={actions}
        extra={
          <button
            type="button"
            className={
              primary
                ? 'cursor-pointer rounded-lg bg-blue-600 px-3 py-1 text-[12px] font-semibold text-white shadow-2xs transition-colors hover:bg-blue-700'
                : 'cursor-pointer rounded-lg border border-slate-200 bg-white px-3 py-1 text-[12px] font-semibold text-slate-800 transition-colors hover:border-blue-300 hover:text-blue-700'
            }
            onClick={() => onSettle(conflict.id)}
          >
            Settle this
          </button>
        }
      >
        {/* Clean stacked A vs B quotes (no cramped 2-column wrapping!) */}
        <div className="mt-2.5 space-y-1.5 rounded-xl bg-slate-50/90 p-2.5">
          {[conflict.side_a, conflict.side_b].map((side, index) => (
            <div key={index} className="flex items-baseline gap-2">
              <span className="w-5 shrink-0 text-[10.5px] font-bold tracking-wider text-slate-400 uppercase">
                {index === 0 ? 'A' : 'B'}
              </span>
              <div className="min-w-0 flex-1">
                {side.evidence.length ? (
                  <Quotes evidence={side.evidence} onFind={() => onFind(item.id)} />
                ) : (
                  <p className="text-[13px] font-medium text-slate-700">{side.statement}</p>
                )}
              </div>
            </div>
          ))}
        </div>

        <p className="mt-2 text-[13px] leading-relaxed text-slate-500">{summaryNote}</p>
        <BuddyAskBox question={question} />
      </ItemBody>
    </li>
  )
}

export function MissingRow({
  item,
  question,
  selected,
  actions,
  onConfirm,
}: RowProps<MissingItem> & { question?: string; onConfirm: (itemId: string) => void }) {
  return (
    <li
      className={`float-card rounded-xl border border-slate-200/80 bg-white p-4 shadow-[0_2px_8px_-4px_rgba(15,23,42,0.06)] ${
        selected ? 'border-blue-500 ring-2 ring-blue-500/20' : ''
      }`}
      data-row={item.id}
      data-selected={selected}
    >
      <ItemBody
        item={item}
        actions={actions}
        extra={
          <button
            type="button"
            className="cursor-pointer font-semibold text-blue-600 hover:text-blue-700"
            onClick={() => onConfirm(item.id)}
          >
            Mark as confirmed
          </button>
        }
      >
        <p className="mt-1.5 text-[13px] leading-relaxed text-slate-500">{item.why}</p>
        <BuddyAskBox question={question} />
      </ItemBody>
    </li>
  )
}
