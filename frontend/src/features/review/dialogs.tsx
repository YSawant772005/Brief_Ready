import { useState, type FormEvent, type ReactNode } from 'react'
import { api } from '../../api/client'
import { ApiError, errorMessage } from '../../api/errors'
import { useChange } from '../../api/queries'
import type {
  Category,
  ConflictView,
  MissingItem,
  ProjectDetail,
  UnclearItem,
} from '../../api/types'
import { Dialog } from '../../components/Dialog'
import { useAnnounce } from '../../components/toastContext'
import { CATEGORIES } from '../../lib/labels'

/** Sends a change from a dialog. On failure the dialog stays open with what was typed. */
function useDialogSave(projectId: string, done: string, onClose: () => void) {
  const change = useChange(projectId)
  const announce = useAnnounce()
  return {
    busy: change.isPending,
    error: change.error,
    save: (send: (latest: () => ProjectDetail) => Promise<ProjectDetail>) =>
      change.mutate(send, {
        onSuccess: () => {
          announce(done)
          onClose()
        },
      }),
  }
}

function Problem({ error, current }: { error: unknown; current?: string }) {
  if (!error) return null
  const conflict = error instanceof ApiError && error.code === 'VERSION_CONFLICT'
  return (
    <div role="alert" className="mt-3 rounded-lg border border-unclear bg-unclear-bg p-3">
      {conflict ? (
        <>
          <p className="font-semibold">This was changed elsewhere.</p>
          {current && <p>Saved now: {current}</p>}
          <p>What you typed is still here. Save again to use it.</p>
        </>
      ) : (
        <p>Not saved. {errorMessage(error)}</p>
      )}
    </div>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="mt-3 block font-semibold">
      {label}
      <span className="mt-1 block font-normal">{children}</span>
    </label>
  )
}

function Buttons({ onClose, submit, disabled }: { onClose: () => void; submit: string; disabled: boolean }) {
  return (
    <div className="mt-5 flex flex-wrap justify-end gap-3">
      <button type="button" className="btn-secondary" onClick={onClose}>
        Cancel
      </button>
      <button type="submit" className="btn-primary" disabled={disabled}>
        {submit}
      </button>
    </div>
  )
}

const HOW_PLACEHOLDER = 'For example: phone call, 3 Jan'

export function ConfirmDialog({
  projectId,
  item,
  onClose,
}: {
  projectId: string
  item: UnclearItem | MissingItem
  onClose: () => void
}) {
  const [answer, setAnswer] = useState('')
  const [note, setNote] = useState('')
  const { save, busy, error } = useDialogSave(projectId, 'Marked as confirmed', onClose)
  const text = item.user_text ?? item.statement

  function submit(event: FormEvent) {
    event.preventDefault()
    save(() =>
      api.confirmItem(item.id, {
        version: item.version,
        answer: answer.trim(),
        note: note.trim() || null,
      }),
    )
  }

  return (
    <Dialog open onClose={onClose} title="What did the client decide?">
      <form onSubmit={submit}>
        <p className="font-semibold">{text}</p>
        {'evidence' in item && item.evidence.length > 0 ? (
          <p className="mt-1">
            The client wrote:{' '}
            <span className="client-words">
              {item.evidence.map((e) => `“${e.quote}”`).join(' ')}
            </span>
          </p>
        ) : (
          <p className="mt-1 text-muted">The message doesn't mention this.</p>
        )}
        <Field label="Answer">
          <textarea
            className="field"
            rows={2}
            maxLength={500}
            required
            value={answer}
            onChange={(event) => setAnswer(event.target.value)}
          />
        </Field>
        <Field label="How do you know? (optional)">
          <input
            className="field"
            maxLength={200}
            placeholder={HOW_PLACEHOLDER}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </Field>
        <p className="mt-2 text-[13px] text-muted">
          This will be labelled "Confirmed by you". If you don't know yet, cancel and leave it open.
        </p>
        <Problem error={error} current={text} />
        <Buttons onClose={onClose} submit="Mark as confirmed" disabled={busy || !answer.trim()} />
      </form>
    </Dialog>
  )
}

type Choice = 'kept_a' | 'kept_b' | 'other'

export function ConflictDialog({
  projectId,
  conflict,
  onClose,
}: {
  projectId: string
  conflict: ConflictView
  onClose: () => void
}) {
  const isSchedule = conflict.nature === 'schedule_risk'
  const title = isSchedule
    ? 'How should the timing work?'
    : conflict.nature === 'possible_contradiction'
      ? 'Which matters more?'
      : 'Which is right?'
  const [choice, setChoice] = useState<Choice | null>(isSchedule ? 'other' : null)
  const [other, setOther] = useState('')
  const [note, setNote] = useState('')
  const { save, busy, error } = useDialogSave(projectId, 'Conflict settled', onClose)

  const sides = [
    ['kept_a', conflict.side_a],
    ['kept_b', conflict.side_b],
  ] as const

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!choice) return
    save(() =>
      api.resolveConflict(conflict.id, {
        choice,
        answer: choice === 'other' ? other.trim() : null,
        note: note.trim() || null,
      }),
    )
  }

  const ready = choice !== null && (choice !== 'other' || other.trim() !== '')

  return (
    <Dialog open onClose={onClose} title={title}>
      <form onSubmit={submit}>
        <p className="text-[14px] text-muted">{conflict.explanation}</p>
        {isSchedule ? (
          <Field label="What timing should be in the brief?">
            <textarea
              className="field"
              rows={2}
              maxLength={500}
              required
              value={other}
              onChange={(event) => setOther(event.target.value)}
            />
          </Field>
        ) : (
          <fieldset className="mt-2">
            <legend className="sr-only">{title}</legend>
            {sides.map(([value, side]) => (
              <label key={value} className="tap flex items-start gap-3 py-2">
                <input
                  type="radio"
                  name="side"
                  className="mt-1"
                  checked={choice === value}
                  onChange={() => setChoice(value)}
                />
                <span className="client-words">
                  {side.evidence.length
                    ? side.evidence.map((e) => `“${e.quote}”`).join(' ')
                    : side.statement}
                </span>
              </label>
            ))}
            <label className="tap flex items-center gap-3 py-2">
              <input
                type="radio"
                name="side"
                checked={choice === 'other'}
                onChange={() => setChoice('other')}
              />
              Something else
            </label>
            {choice === 'other' && (
              <textarea
                className="field"
                rows={2}
                maxLength={500}
                aria-label="Something else"
                value={other}
                onChange={(event) => setOther(event.target.value)}
              />
            )}
          </fieldset>
        )}
        <Field label="How do you know? (optional)">
          <input
            className="field"
            maxLength={200}
            placeholder={HOW_PLACEHOLDER}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </Field>
        <p className="mt-2 text-[13px] text-muted">
          This will be labelled "Confirmed by you". Leave it unresolved if you don't know yet.
        </p>
        <Problem error={error} />
        <Buttons onClose={onClose} submit="Save" disabled={busy || !ready} />
      </form>
    </Dialog>
  )
}

export function AddItemDialog({
  projectId,
  title,
  onClose,
}: {
  projectId: string
  title: string
  onClose: () => void
}) {
  const [category, setCategory] = useState<Category>('feature')
  const [text, setText] = useState('')
  const [note, setNote] = useState('')
  const { save, busy, error } = useDialogSave(projectId, 'Added', onClose)

  function submit(event: FormEvent) {
    event.preventDefault()
    save(() => api.addItem(projectId, { category, text: text.trim(), note: note.trim() || null }))
  }

  return (
    <Dialog open onClose={onClose} title={title}>
      <form onSubmit={submit}>
        <Field label="Section">
          <select
            className="field"
            value={category}
            onChange={(event) => setCategory(event.target.value as Category)}
          >
            {CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="What was decided?">
          <textarea
            className="field"
            rows={2}
            maxLength={500}
            required
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
        </Field>
        <Field label="How do you know? (optional)">
          <input
            className="field"
            maxLength={200}
            placeholder={HOW_PLACEHOLDER}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </Field>
        <p className="mt-2 text-[13px] text-muted">This will be labelled "Added by you".</p>
        <Problem error={error} />
        <Buttons onClose={onClose} submit="Add" disabled={busy || !text.trim()} />
      </form>
    </Dialog>
  )
}
