import { useEffect, useRef, useState } from 'react'
import { api } from '../../api/client'
import { ApiError, errorMessage } from '../../api/errors'
import { useChange } from '../../api/queries'
import type { ProjectDetail } from '../../api/types'

export function Notes({ project }: { project: ProjectDetail }) {
  const change = useChange(project.id)
  const [draft, setDraft] = useState(project.notes)
  // The server value the draft was last based on.
  const [base, setBase] = useState(project.notes)
  const [status, setStatus] = useState('')
  const [attempt, setAttempt] = useState(0)
  const dirty = draft !== base
  const elsewhere = project.notes !== base && dirty

  if (project.notes !== base && !dirty) {
    setBase(project.notes)
    setDraft(project.notes)
  }

  async function save(text: string) {
    setStatus((previous) => (previous.startsWith('Not saved') ? previous : 'Saving…'))
    try {
      await change.mutateAsync(() => api.updateProject(project.id, { notes: text }))
      setBase(text)
      setStatus('Saved')
    } catch (error) {
      if (error instanceof ApiError && error.isTransient) {
        setStatus("Not saved. We'll keep trying.")
        setTimeout(() => setAttempt((n) => n + 1), 5000)
      } else {
        setStatus(`Not saved. ${errorMessage(error)}`)
      }
    }
  }

  const saveRef = useRef(save)
  const latest = useRef({ draft, base, id: project.id })
  useEffect(() => {
    saveRef.current = save
    latest.current = { draft, base, id: project.id }
  })

  useEffect(() => {
    if (!dirty || elsewhere) return
    const timer = setTimeout(() => void saveRef.current(draft), 800)
    return () => clearTimeout(timer)
  }, [draft, dirty, elsewhere, attempt])

  // Leaving the tab before the pause ends must not lose the last words.
  useEffect(
    () => () => {
      const { draft, base, id } = latest.current
      if (draft !== base) api.updateProject(id, { notes: draft }).catch(() => {})
    },
    [],
  )

  return (
    <section className="mt-8">
      <label htmlFor="notes" className="mb-2 block text-[17px] font-semibold">
        Notes
      </label>
      <textarea
        id="notes"
        className="field"
        rows={5}
        maxLength={5000}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
      />
      <p role="status" className="mt-1 text-[13px] text-muted">
        {status}
      </p>
      {elsewhere && (
        <div role="alert" className="mt-2 rounded-lg border border-unclear bg-unclear-bg p-3">
          <p className="font-semibold">This was changed elsewhere.</p>
          <p className="whitespace-pre-wrap">Saved now: {project.notes || '(empty)'}</p>
          <p>Yours is in the box above.</p>
          <div className="mt-2 flex gap-4">
            <button type="button" className="btn-secondary" onClick={() => setBase(project.notes)}>
              Save mine
            </button>
            <button
              type="button"
              className="btn-text"
              onClick={() => {
                setBase(project.notes)
                setDraft(project.notes)
              }}
            >
              Keep the other
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
