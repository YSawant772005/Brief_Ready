import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Circle, CircleDot } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { api } from '../../api/client'
import { projectKey } from '../../api/queries'
import type { ProjectDetail, RunState } from '../../api/types'

const STAGES = [
  'Reading the request',
  'Checking every quote',
  'Looking for missing decisions',
  'Preparing your review',
]

const STAGE_INDEX: Record<RunState, number> = {
  queued: 0,
  extracting: 0,
  verifying: 1,
  discovering: 2,
  done: 3,
  done_limited: 3,
  failed: 3,
}

const isFinished = (state: RunState) =>
  state === 'done' || state === 'done_limited' || state === 'failed'

export function Progress({ project }: { project: ProjectDetail }) {
  const queryClient = useQueryClient()
  const [started] = useState(() => Date.now())
  const [slow, setSlow] = useState(false)
  const notified = useRef(false)

  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 30_000)
    return () => clearTimeout(timer)
  }, [])

  const run = useQuery({
    queryKey: ['run', project.id],
    queryFn: () => api.getRun(project.id),
    gcTime: 0,
    refetchInterval: (query) => {
      const state = query.state.data?.state ?? project.run.state
      if (isFinished(state)) return false
      return Date.now() - started > 20_000 ? 3000 : 1500
    },
  })

  const state = run.data?.state ?? project.run.state

  useEffect(() => {
    if (isFinished(state) && !notified.current) {
      notified.current = true
      void queryClient.invalidateQueries({ queryKey: projectKey(project.id) })
    }
  }, [state, project.id, queryClient])

  const current = STAGE_INDEX[state]
  const stageLabel = run.data?.stage_label ?? project.run.stage_label

  return (
    <div className="mx-auto grid max-w-5xl gap-8 px-4 py-8 sm:px-6 md:grid-cols-2">
      <section className="order-2 md:order-1" aria-labelledby="request-title">
        <h2 id="request-title" className="mb-3">
          The request
        </h2>
        <p className="client-words rounded-lg border border-line bg-surface p-5 whitespace-pre-wrap">
          {project.request_text}
        </p>
      </section>
      <section className="order-1 md:order-2">
        <h1>Analysing</h1>
        <ol className="mt-4 space-y-3">
          {STAGES.map((stage, index) => {
            const Icon = index < current ? Check : index === current ? CircleDot : Circle
            return (
              <li
                key={stage}
                aria-current={index === current ? 'step' : undefined}
                className={`flex items-center gap-3 ${index === current ? 'font-semibold' : 'text-muted'}`}
              >
                <Icon size={18} aria-hidden className={index <= current ? 'text-primary' : ''} />
                {stage}
                {index < current && <span className="sr-only">, done</span>}
              </li>
            )
          })}
        </ol>
        <div role="status" aria-live="polite" className="mt-4 space-y-2 text-muted">
          <p>{stageLabel}</p>
          {state === 'queued' && (
            <p>
              BriefReady checks one request at a time so free model limits last. Your place is kept.
            </p>
          )}
          {slow && (
            <p>
              Still working. BriefReady checks one request at a time, so it can take a minute or two
              when it&apos;s busy.
            </p>
          )}
          {run.isError && <p>We can&apos;t check progress right now. We&apos;ll keep trying.</p>}
        </div>
      </section>
    </div>
  )
}
