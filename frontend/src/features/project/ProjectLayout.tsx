import {
  ChevronDown,
  FileText,
  Layers,
  LayoutGrid,
  MessageSquareText,
  TrendingUp,
} from 'lucide-react'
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

const NOTICE_BADGES: Record<string, { chip: string; detail: string }> = {
  sample_result_reused: {
    chip: 'Sample project',
    detail: 'Saved result for a sample request — paste your own message for a live analysis.',
  },
  same_request_reused: {
    chip: '$0 Reused',
    detail: 'Matched an identical past request at $0. Groq AI runs automatically once the client replies.',
  },
  similar_request_reused: {
    chip: '$0 Reused',
    detail: 'Matched a similar past request at $0. Groq AI runs automatically once the client replies.',
  },
  conflict_check_unavailable: {
    chip: 'Partial conflict check',
    detail: 'The conflict check could not finish, so some contradictions may be missing.',
  },
  support_check_unavailable: {
    chip: 'Partial quote check',
    detail: 'The second quote check could not finish. Unsure lines are marked unclear, not confirmed.',
  },
  no_requirements_found: {
    chip: 'No firm scope yet',
    detail: 'No firm requirements found in this message. Nothing has been guessed for you.',
  },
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
  if (
    (active || state === 'failed') &&
    !pathname.endsWith('/review') &&
    !pathname.endsWith('/reply') &&
    !pathname.endsWith('/chat')
  ) {
    return <Navigate to={`/p/${project.id}/review`} replace />
  }
  if (active) return <Progress project={project} />

  if (state === 'failed') {
    return (
      <div className="mx-auto max-w-2xl px-4 py-10">
        <h1>We couldn&apos;t analyse this request. Your text is saved.</h1>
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
        <p className="client-words card p-5 whitespace-pre-wrap">{project.request_text}</p>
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
      <Outlet />
    </>
  )
}

function ProjectHeader({ project }: { project: ProjectDetail }) {
  const { summary } = project
  const total = Math.max(1, summary.confirmed + summary.unclear + summary.missing)
  const confirmedPct = Math.round((summary.confirmed / total) * 100)
  const openQuestions = project.questions.length
  const openReview = summary.unclear
  const activeNotice = project.run.notices.find((n) => n in NOTICE_BADGES)
  const noticeMeta = activeNotice ? NOTICE_BADGES[activeNotice] : null

  const tabs = [
    {
      path: 'review',
      label: 'Review',
      icon: LayoutGrid,
      badge: openReview > 0 ? openReview : null,
      badgeTone: 'amber' as const,
    },
    {
      path: 'reply',
      label: '1-to-1 Chat',
      icon: MessageSquareText,
      badge: openQuestions > 0 ? openQuestions : null,
      badgeTone: 'blue' as const,
    },
    {
      path: 'estimate',
      label: 'Market Value',
      icon: TrendingUp,
      badge: null,
      badgeTone: 'blue' as const,
    },
    {
      path: 'brief',
      label: 'Final Doc',
      icon: FileText,
      badge: summary.confirmed > 0 ? summary.confirmed : null,
      badgeTone: 'emerald' as const,
    },
  ]

  return (
    <div className="border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
        {/* Left: Compact Project Identity */}
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-[0_6px_14px_-4px_rgba(37,99,235,0.45)]">
            <Layers size={16} aria-hidden />
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="max-w-[280px] truncate text-[17px] font-bold tracking-tight text-slate-950 sm:max-w-[380px]">
                {project.title}
              </h1>
              <ProjectTypeControl project={project} />
              {noticeMeta && (
                <span
                  title={noticeMeta.detail}
                  className="hidden cursor-help rounded-full border border-blue-200/80 bg-blue-50/80 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 md:inline-flex"
                >
                  {noticeMeta.chip}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Center/Right: Sleek Segmented Tab Switcher + Compact Progress */}
        <div className="flex flex-wrap items-center gap-4">
          <nav
            aria-label="Project"
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200/80 bg-slate-100/75 p-1"
          >
            {tabs.map(({ path, label, icon: Icon, badge, badgeTone }) => (
              <NavLink
                key={path}
                to={`/p/${project.id}/${path}`}
                className={({ isActive }) =>
                  `inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] font-semibold transition-all duration-150 ${
                    isActive
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-slate-600 hover:bg-white/80 hover:text-slate-950'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon size={13.5} aria-hidden />
                    <span>{label}</span>
                    {badge !== null && (
                      <span
                        className={`rounded-full px-1.5 text-[11px] font-bold tabular-nums ${
                          isActive
                            ? 'bg-white/20 text-white'
                            : badgeTone === 'amber'
                              ? 'bg-amber-100 text-amber-800'
                              : badgeTone === 'emerald'
                                ? 'bg-emerald-100 text-emerald-700'
                                : 'bg-blue-100/80 text-blue-700'
                        }`}
                      >
                        {badge}
                      </span>
                    )}
                  </>
                )}
              </NavLink>
            ))}
          </nav>

          {/* Compact Scope Progress Pill */}
          <div className="hidden items-center gap-2 xl:flex">
            <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-200/90">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 transition-all duration-500"
                style={{ width: `${Math.max(confirmedPct, summary.confirmed > 0 ? 8 : 0)}%` }}
              />
            </div>
            <span className="text-[12px] font-semibold text-slate-500 tabular-nums">
              {confirmedPct}% locked
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}

function ProjectTypeControl({ project }: { project: ProjectDetail }) {
  const change = useChange(project.id)
  const announce = useAnnounce()
  const { id, label, source } = project.project_type

  function choose(next: string) {
    if (next === id) return
    change.mutate(() => api.updateProject(project.id, { project_type: next as ProjectType }), {
      onSuccess: () => announce('Project type changed'),
      onError: (error) => announce(`Not saved. ${errorMessage(error)}`),
    })
  }

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-slate-200/90 bg-slate-50 px-2.5 py-0.5 text-[11.5px] font-semibold text-slate-600 transition-colors hover:border-blue-300 hover:bg-blue-50/70 hover:text-blue-700 disabled:opacity-50"
        disabled={change.isPending}
      >
        <span>
          {label}
          {source === 'user' ? ' (yours)' : ''}
        </span>
        <ChevronDown size={11.5} className="text-slate-400" aria-hidden />
        <span className="sr-only">Change project type</span>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="start"
          sideOffset={6}
          className="z-50 min-w-52 rounded-xl border border-slate-200/90 bg-white p-1.5 shadow-xl shadow-slate-900/10"
        >
          <DropdownMenu.RadioGroup value={id} onValueChange={choose}>
            {PROJECT_TYPES.map((type) => (
              <DropdownMenu.RadioItem
                key={type.id}
                value={type.id}
                className="tap flex cursor-pointer items-center rounded-lg px-3 py-1.5 text-[13px] font-medium text-slate-700 transition-colors data-highlighted:bg-blue-50 data-highlighted:text-blue-700 data-[state=checked]:font-semibold data-[state=checked]:text-blue-700"
              >
                {type.label}
                <DropdownMenu.ItemIndicator className="ml-auto pl-3 text-blue-600">
                  ✓
                </DropdownMenu.ItemIndicator>
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}
