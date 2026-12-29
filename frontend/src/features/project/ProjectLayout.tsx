import { ChevronDown } from 'lucide-react'
import { DropdownMenu } from 'radix-ui'
import { Navigate, NavLink, Outlet, useLocation, useParams } from 'react-router'
import { api } from '../../api/client'
import { ApiError, errorMessage } from '../../api/errors'
import { useChange, useProject } from '../../api/queries'
import type { ProjectDetail, ProjectType } from '../../api/types'
import { NotFound } from '../../app/NotFound'
import { Notice } from '../../components/Notice'
import { useAnnounce } from '../../components/toastContext'
import { PROJECT_TYPES } from '../../lib/labels'
import { Progress } from './Progress'
import { useRetry } from './useRetry'

const NOTICES: Record<string, string> = {
  sample_result_reused:
    'This is a saved result for a sample request. Paste your own message for a live analysis.',
  conflict_check_unavailable:
    'The conflict check could not finish, so some contradictions may be missing.',
  support_check_unavailable:
    'The second check of quotes against the message could not finish. Unsure lines are marked unclear, not confirmed.',
  no_requirements_found:
    'We could not find firm requirements in this message. Nothing has been guessed for you.',
}

export function ProjectLayout() {
  const { id = '' } = useParams()
  const { pathname } = useLocation()
  const query = useProject(id)
  const retry = useRetry(id)
  const project = query.data

  if (!project) {
    if (query.error instanceof ApiError && (query.error.status === 404 || query.error.status === 422)) {
      return <NotFound message="This project doesn't exist or has been deleted." />
    }
    return (
      <div className="mx-auto max-w-xl px-4 py-16" role="status">
        {query.isError ? (
          <>
            <p>{errorMessage(query.error)}</p>
            <button type="button" className="btn-primary mt-4" onClick={() => void query.refetch()}>
              Try again
            </button>
          </>
        ) : (
          <p className="text-muted">Loading…</p>
        )}
      </div>
    )
  }

  const { state } = project.run
  const active = !['done', 'done_limited', 'failed'].includes(state)
  if ((active || state === 'failed') && !pathname.endsWith('/review')) {
    return <Navigate to={`/p/${project.id}/review`} replace />
  }
  if (active) return <Progress project={project} />

  if (state === 'failed') {
    return (
      <div className="mx-auto max-w-2xl px-4 py-10">
        <h1>We couldn't analyse this request. Your text is saved.</h1>
        {project.run.error && <p className="mt-2 text-muted">{project.run.error.message}</p>}
        <button
          type="button"
          className="btn-primary mt-4"
          disabled={retry.isPending}
          onClick={() => retry.mutate()}
        >
          Try again
        </button>
        <h2 className="mt-8 mb-3">The request</h2>
        <p className="client-words rounded-lg border border-line bg-surface p-5 whitespace-pre-wrap">
          {project.request_text}
        </p>
      </div>
    )
  }

  return (
    <>
      <ProjectHeader project={project} />
      {state === 'done_limited' && (
        <div className="mx-auto max-w-[1440px] px-4 pt-4 sm:px-6">
          <Notice
            action={
              project.run.can_retry && (
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={retry.isPending}
                  onClick={() => retry.mutate()}
                >
                  Try again
                </button>
              )
            }
          >
            {project.run.limited_reason ??
              'The model could not finish, so this is a partial check.'}{' '}
            {project.summary.confirmed === 0
              ? 'Nothing has been confirmed.'
              : 'Only what you confirmed or added yourself is marked Confirmed.'}
          </Notice>
        </div>
      )}
      {project.run.notices.some((n) => n in NOTICES) && (
        <ul className="mx-auto max-w-[1440px] px-4 pt-3 text-muted sm:px-6">
          {project.run.notices
            .filter((n) => n in NOTICES)
            .map((notice) => (
              <li key={notice}>{NOTICES[notice]}</li>
            ))}
        </ul>
      )}
      <Outlet />
    </>
  )
}

function ProjectHeader({ project }: { project: ProjectDetail }) {
  const { summary } = project
  const open = summary.key_decisions_open
  return (
    <div className="border-b border-line bg-surface px-4 pt-5 sm:px-6">
      <h1>{project.title}</h1>
      <p className="mt-2">
        <strong>{summary.confirmed}</strong> confirmed, <strong>{summary.unclear}</strong> unclear,{' '}
        <strong>{summary.missing}</strong> missing.{' '}
        <strong>
          {open === 0
            ? 'No key decisions are open.'
            : open === 1
              ? '1 key decision is still open.'
              : `${open} key decisions are still open.`}
        </strong>
      </p>
      <ProjectTypeControl project={project} />
      <nav aria-label="Project" className="mt-3 flex gap-6">
        {['review', 'questions', 'brief'].map((tab) => (
          <NavLink
            key={tab}
            to={`/p/${project.id}/${tab}`}
            className={({ isActive }) =>
              `tap border-b-[3px] py-2 font-semibold capitalize ${
                isActive ? 'border-primary text-ink' : 'border-transparent text-muted'
              }`
            }
          >
            {tab}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}

function ProjectTypeControl({ project }: { project: ProjectDetail }) {
  const change = useChange(project.id)
  const announce = useAnnounce()
  const { id, label, source } = project.project_type
  const phrase = PROJECT_TYPES.find((type) => type.id === id)?.phrase ?? label

  function choose(next: string) {
    if (next === id) return
    change.mutate(() => api.updateProject(project.id, { project_type: next as ProjectType }), {
      onSuccess: () => announce('Project type changed'),
      onError: (error) => announce(`Not saved. ${errorMessage(error)}`),
    })
  }

  return (
    <p className="text-muted">
      Treated as {phrase}
      {source === 'user' ? ', as you chose.' : '.'}{' '}
      <DropdownMenu.Root>
        <DropdownMenu.Trigger className="btn-text" disabled={change.isPending}>
          Change
          <ChevronDown size={14} aria-hidden />
          <span className="sr-only"> project type</span>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            align="start"
            className="z-50 min-w-52 rounded-lg border border-line bg-surface p-1 shadow-lg"
          >
            <DropdownMenu.RadioGroup value={id} onValueChange={choose}>
              {PROJECT_TYPES.map((type) => (
                <DropdownMenu.RadioItem
                  key={type.id}
                  value={type.id}
                  className="tap flex cursor-pointer items-center rounded px-3 py-1.5 data-highlighted:bg-canvas data-[state=checked]:font-semibold"
                >
                  {type.label}
                  <DropdownMenu.ItemIndicator className="ml-auto pl-3">✓</DropdownMenu.ItemIndicator>
                </DropdownMenu.RadioItem>
              ))}
            </DropdownMenu.RadioGroup>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
    </p>
  )
}
