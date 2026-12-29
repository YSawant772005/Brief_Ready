import { useEffect, useRef, useState } from 'react'
import { ApiError, errorMessage } from '../api/errors'
import { useAnnounce } from './toastContext'

const RETRY_MS = 5000

/**
 * Editor for one line of wording. The text the user typed is never thrown away until it is saved or
 * they choose to drop it.
 */
export function EditText({
  label,
  initial,
  current,
  version,
  onSave,
  onClose,
}: {
  label: string
  initial: string
  /** The wording saved on the server now, shown if it changed elsewhere. */
  current: string
  version: number
  onSave: (text: string, version: number) => Promise<unknown>
  onClose: () => void
}) {
  const [draft, setDraft] = useState(initial)
  const [baseVersion] = useState(version)
  const [state, setState] = useState<'idle' | 'saving' | 'offline' | 'conflict'>('idle')
  const [error, setError] = useState<string | null>(null)
  const announce = useAnnounce()
  const saving = useRef(false)

  async function save(useVersion: number = baseVersion) {
    const text = draft.trim()
    if (!text || saving.current) return
    saving.current = true
    setError(null)
    setState((previous) => (previous === 'offline' ? previous : 'saving'))
    try {
      await onSave(text, useVersion)
      announce('Saved')
      onClose()
    } catch (failure) {
      if (failure instanceof ApiError && failure.isTransient) {
        setState('offline')
      } else if (failure instanceof ApiError && failure.code === 'VERSION_CONFLICT') {
        setState('conflict')
      } else {
        setState('idle')
        setError(errorMessage(failure))
      }
    } finally {
      saving.current = false
    }
  }

  const saveRef = useRef(save)
  useEffect(() => {
    saveRef.current = save
  })

  useEffect(() => {
    if (state !== 'offline') return
    const retry = () => void saveRef.current()
    const timer = setInterval(retry, RETRY_MS)
    window.addEventListener('online', retry)
    return () => {
      clearInterval(timer)
      window.removeEventListener('online', retry)
    }
  }, [state])

  return (
    <form
      className="my-1"
      onSubmit={(event) => {
        event.preventDefault()
        void save()
      }}
    >
      <textarea
        className="field"
        rows={2}
        maxLength={500}
        aria-label={label}
        autoFocus
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape') onClose()
          if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault()
            void save()
          }
        }}
      />
      <div role="status">
        {state === 'offline' && (
          <p className="mt-1 text-unclear">Not saved. We'll keep trying.</p>
        )}
        {error && <p className="mt-1 text-missing">Not saved. {error}</p>}
      </div>
      {state === 'conflict' ? (
        <div role="alert" className="mt-2 rounded-lg border border-unclear bg-unclear-bg p-3">
          <p className="font-semibold">This was changed elsewhere.</p>
          <p className="mt-1">Saved now: {current}</p>
          <p>Yours: {draft}</p>
          <div className="mt-2 flex flex-wrap gap-4">
            <button type="button" className="btn-secondary" onClick={() => void save(version)}>
              Save mine
            </button>
            <button type="button" className="btn-text" onClick={onClose}>
              Keep the other
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-2 flex gap-4">
          <button type="submit" className="btn-secondary" disabled={!draft.trim() || state === 'saving'}>
            Save
          </button>
          <button type="button" className="btn-text" onClick={onClose}>
            Cancel
          </button>
        </div>
      )}
    </form>
  )
}
