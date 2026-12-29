import { useMutation, useQuery } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { api } from '../../api/client'
import { errorMessage } from '../../api/errors'
import { StatusLabel } from '../../components/StatusLabel'
import { codePointLength } from '../../lib/textRanges'
import { FALLBACK_SAMPLES } from './samples'

const DRAFT_KEY = 'briefready.draft'
const MIN = 10
const MAX = 6_000
const COUNT_FROM = 5_000

function readDraft(): { text: string } {
  try {
    const saved = JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? '{}')
    return { text: saved.text ?? '' }
  } catch {
    return { text: '' }
  }
}

export function HomePage() {
  const [draft, setDraft] = useState(readDraft)
  const navigate = useNavigate()
  const box = useRef<HTMLTextAreaElement>(null)

  function update(change: Partial<typeof draft>) {
    const next = { ...draft, ...change }
    setDraft(next)
    try {
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify(next))
    } catch {
      // Storage can be unavailable; the text is still on screen.
    }
  }

  const create = useMutation({
    mutationFn: () => api.createProject({ request_text: draft.text }),
    onSuccess: ({ project_id }) => {
      sessionStorage.removeItem(DRAFT_KEY)
      void navigate(`/p/${project_id}/review`)
    },
  })

  const fetched = useQuery({ queryKey: ['samples'], queryFn: api.listSamples, retry: false })
  const samples = fetched.data?.length ? fetched.data : FALLBACK_SAMPLES

  const trimmed = draft.text.trim()
  const length = codePointLength(trimmed)
  const ready = length >= MIN && length <= MAX && /\p{L}/u.test(trimmed)

  function submit() {
    if (ready && !create.isPending) create.mutate()
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
      <h1 className="text-[28px] sm:text-[32px]">See what your client actually said.</h1>
      <p className="mt-2 max-w-2xl text-muted">
        Paste a project request. BriefReady separates what's confirmed from what's vague or missing,
        and gives you the questions to send back.
      </p>

      <form
        className="mt-6"
        onSubmit={(event) => {
          event.preventDefault()
          submit()
        }}
      >
        <label htmlFor="request" className="mb-1 block font-semibold">
          Client request
        </label>
        <p className="mb-2 text-[14px] text-muted">
          Paste the client&apos;s message below. This is the only thing we need — no project name, budget
          or dates to fill in first.
        </p>
        <textarea
          id="request"
          ref={box}
          className="field client-words min-h-56"
          rows={8}
          placeholder="Paste the client's email or chat here"
          value={draft.text}
          aria-describedby="request-help privacy"
          onChange={(event) => update({ text: event.target.value })}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
              event.preventDefault()
              submit()
            }
          }}
        />
        <p id="request-help" className="mt-1 text-[13px] text-muted">
          {length > MAX
            ? `${length.toLocaleString('en-GB')} characters. The limit is 6,000.`
            : length >= COUNT_FROM
              ? `${length.toLocaleString('en-GB')} of 6,000 characters`
              : 'At least a sentence. Press Ctrl+Enter to analyse.'}
        </p>
        {create.isError && (
          <p role="alert" className="mt-2 text-missing">
            {errorMessage(create.error)}
          </p>
        )}

        <div className="sticky bottom-0 z-10 -mx-4 mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-line bg-canvas px-4 py-3 sm:static sm:mx-0 sm:border-0 sm:p-0">
          <span className="text-[13px] text-muted">Nothing else to fill in.</span>
          <button type="submit" className="btn-primary" disabled={!ready || create.isPending}>
            {create.isPending ? 'Analysing…' : 'Analyse request'}
          </button>
        </div>
      </form>

      <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-1">
        <span className="text-muted">Try a sample:</span>
        {samples.map((sample) => (
          <button
            key={sample.id}
            type="button"
            className="btn-text"
            onClick={() => {
              update({ text: sample.text })
              box.current?.focus()
            }}
          >
            {sample.label}
          </button>
        ))}
      </div>
      <p id="privacy" className="mt-4 text-[13px] text-muted">
        Your text is sent to Groq, which runs the open models that analyse it, and is deleted from
        BriefReady after 30 days. Remove passwords and personal details first.
      </p>

      <section className="mt-12 border-t border-line pt-6" aria-labelledby="example">
        <h2 id="example">An example</h2>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <div>
            <p className="text-[13px] font-medium text-muted">The client wrote</p>
            <p className="client-words mt-1">
              <span className="mark mark-confirmed cursor-auto">Build a</span>{' '}
              <span className="mark mark-unclear cursor-auto">modern</span>{' '}
              <span className="mark mark-confirmed cursor-auto">website</span>{' '}
              <span className="mark mark-unclear cursor-auto">quickly</span>.
            </p>
          </div>
          <ul className="space-y-2">
            <li className="flex gap-3">
              <StatusLabel status="confirmed" /> A website is to be built.
            </li>
            <li className="flex gap-3">
              <StatusLabel status="unclear" /> "modern" and "quickly"
            </li>
            <li className="flex gap-3">
              <StatusLabel status="missing" /> Pages, features, content
            </li>
          </ul>
        </div>
      </section>
    </div>
  )
}
