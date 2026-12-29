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
import { StatusLabel } from '../../components/StatusLabel'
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
    <p className="text-[14px] text-muted">Possible date: {hint}. Our reading, not the client's words.</p>
  )
}

/** Statement, edit box and the actions every item shares. */
function ItemBody({
  item,
  status,
  statusBadge,
  actions,
  children,
  extra,
}: {
  item: ItemBase
  status: 'confirmed' | 'unclear' | 'missing' | 'conflict'
  statusBadge?: ReactNode
  actions: ItemActions
  children?: ReactNode
  extra?: ReactNode
}) {
  const [editing, setEditing] = useState(false)
  const text = item.user_text ?? item.statement
  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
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
            <p className="font-semibold">{text}</p>
          )}
        </div>
        {statusBadge ?? <StatusLabel status={status} />}
      </div>
      {item.user_text !== null && (
        <p className="text-[13px] text-muted">
          Edited by you.{' '}
          <button type="button" className="btn-text" onClick={() => void actions.restoreText(item.id)}>
            Restore original
          </button>
        </p>
      )}
      {children}
      <div className="mt-1 flex flex-wrap gap-x-5">
        {extra}
        <button type="button" className="btn-text" onClick={() => setEditing(true)}>
          Edit<span className="sr-only">: {text}</span>
        </button>
        <button type="button" className="btn-text" onClick={() => void actions.dismiss(item)}>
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
    <li className="row" data-row={item.id} data-selected={selected}>
      <ItemBody
        item={item}
        status="confirmed"
        actions={actions}
        extra={
          item.can_reopen && (
            <button type="button" className="btn-text" onClick={() => void actions.reopen(item.id)}>
              Undo confirmation
            </button>
          )
        }
      >
        {item.is_exclusion && <p className="font-semibold text-muted">Not included in the work</p>}
        {(byYou || added) && (
          <p className="text-[14px]">
            <strong>{byYou ? 'Confirmed by you' : 'Added by you'}</strong>
            {item.confirmation_note && `: ${item.confirmation_note}`}
          </p>
        )}
        {byYou && item.evidence.length > 0 && (
          <p className="text-[13px] text-muted">The client had written:</p>
        )}
        <Quotes evidence={item.evidence} onFind={() => onFind(item.id)} />
        {item.replaces_text && (
          <p className="text-[14px] text-muted">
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
  selected,
  actions,
  onFind,
  onConfirm,
}: RowProps<UnclearItem> & { onConfirm: (itemId: string) => void }) {
  return (
    <li className="row" data-row={item.id} data-selected={selected}>
      <ItemBody
        item={item}
        status="unclear"
        actions={actions}
        extra={
          <button type="button" className="btn-text" onClick={() => onConfirm(item.id)}>
            Mark as confirmed
          </button>
        }
      >
        <Quotes evidence={item.evidence} onFind={() => onFind(item.id)} />
        <p className="text-[14px] text-muted">{item.reason_text}</p>
        <DateHint hint={item.date_hint} />
      </ItemBody>
    </li>
  )
}

const NATURE_VIEW = {
  contradiction: {
    label: 'Contradiction',
    status: 'conflict' as const,
    meaning: 'These two lines give opposite answers, and nothing says one replaces the other.',
    cardClass: 'bg-conflict-bg',
  },
  possible_contradiction: {
    label: 'Possible contradiction',
    status: 'unclear' as const,
    meaning:
      'These pull in different directions. They are not strict opposites, so it is worth asking which matters more.',
    cardClass: 'bg-unclear-bg',
  },
  schedule_risk: {
    label: 'Schedule risk',
    status: 'unclear' as const,
    meaning:
      'This is a timing risk, not a contradiction: one date depends on work or content that arrives later.',
    cardClass: 'bg-unclear-bg',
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
  return (
    <li
      className={`mb-3 rounded-lg p-4 ${view.cardClass} ${selected ? 'ring-2 ring-conflict ring-inset' : ''}`}
      data-row={item.id}
      data-selected={selected}
    >
      <ItemBody
        item={item}
        status="unclear"
        statusBadge={<StatusLabel status={view.status} label={view.label} />}
        actions={actions}
      >
        <p className="text-[14px]">{view.meaning}</p>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {[conflict.side_a, conflict.side_b].map((side, index) => (
            <div key={index} className="rounded border border-line bg-surface p-2.5">
              <p className="text-[12px] font-semibold text-muted uppercase">Phrase {index === 0 ? 'A' : 'B'}</p>
              {side.evidence.length ? (
                <Quotes evidence={side.evidence} onFind={() => onFind(item.id)} />
              ) : (
                <p className="font-semibold">{side.statement}</p>
              )}
            </div>
          ))}
        </div>
        {conflict.explanation && <p className="mt-2 text-[14px]">{conflict.explanation}</p>}
        {item.reason_text && item.reason_text !== conflict.explanation && (
          <p className="text-[14px] text-muted">Why it needs an answer: {item.reason_text}</p>
        )}
        {question && (
          <p className="mt-2 rounded bg-surface px-3 py-2 text-[14px]">
            <span className="font-semibold">Question to ask: </span>
            {question}
          </p>
        )}
        <div className="my-2">
          <button
            type="button"
            className={primary ? 'btn-primary' : 'btn-secondary'}
            onClick={() => onSettle(conflict.id)}
          >
            Settle this
          </button>
        </div>
      </ItemBody>
    </li>
  )
}

export function MissingRow({
  item,
  selected,
  actions,
  onConfirm,
}: RowProps<MissingItem> & { onConfirm: (itemId: string) => void }) {
  return (
    <li className="row" data-row={item.id} data-selected={selected}>
      <ItemBody
        item={item}
        status="missing"
        actions={actions}
        extra={
          <button type="button" className="btn-text" onClick={() => onConfirm(item.id)}>
            Mark as confirmed
          </button>
        }
      >
        <p className="text-[14px] text-muted">{item.why}</p>
      </ItemBody>
    </li>
  )
}
