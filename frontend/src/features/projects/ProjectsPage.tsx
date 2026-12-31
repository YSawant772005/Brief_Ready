import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowRight,
  Clock,
  FileText,
  FolderKanban,
  LayoutGrid,
  Loader2,
  MessageSquareText,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { api } from '../../api/client'
import { errorMessage } from '../../api/errors'
import type { ProjectListItem } from '../../api/types'
import { ConfirmAction } from '../../components/ConfirmAction'
import { useAnnounce } from '../../components/toastContext'
import { daysUntil, formatDate } from '../../lib/labels'

type Filter = 'all' | 'confirmed' | 'pending'

export function ProjectsPage() {
  const queryClient = useQueryClient()
  const announce = useAnnounce()
  const projects = useQuery({ queryKey: ['projects'], queryFn: api.listProjects })
  const [target, setTarget] = useState<ProjectListItem | 'all' | null>(null)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<Filter>('all')

  const remove = useMutation({
    mutationFn: (what: ProjectListItem | 'all') =>
      what === 'all' ? api.deleteWorkspace() : api.deleteProject(what.id),
    onSuccess: (_, what) => {
      if (what === 'all') {
        queryClient.removeQueries({ queryKey: ['project'] })
        queryClient.setQueryData(['projects'], [])
      } else {
        queryClient.removeQueries({ queryKey: ['project', what.id] })
        void queryClient.invalidateQueries({ queryKey: ['projects'] })
      }
      announce(what === 'all' ? 'Everything deleted' : 'Project deleted')
    },
    onError: (error) => announce(`Not deleted. ${errorMessage(error)}`),
    onSettled: () => setTarget(null),
  })

  const list = projects.data
  const filtered = useMemo(() => {
    if (!list) return []
    const q = search.trim().toLowerCase()
    return list.filter((p) => {
      if (q && !p.title.toLowerCase().includes(q)) return false
      if (filter === 'confirmed') return p.summary.confirmed > 0
      if (filter === 'pending') return p.summary.confirmed === 0
      return true
    })
  }, [list, search, filter])

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      {/* WORKSPACE HEADER */}
      <div className="animate-card-enter flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="animate-float-badge flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-[0_8px_20px_-6px_rgba(37,99,235,0.5)]">
            <FolderKanban size={20} aria-hidden />
          </div>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-[24px] font-bold tracking-tight text-slate-950 sm:text-[26px]">
                Projects
              </h1>
              {!!list?.length && (
                <span className="rounded-full border border-blue-200/80 bg-blue-50/90 px-2.5 py-0.5 text-[12px] font-bold text-blue-700 tabular-nums">
                  {list.length}
                </span>
              )}
            </div>
            <p className="mt-0.5 text-[13px] text-slate-500">
              Jump right into Review, 1-to-1 Chat, or your export-ready Brief.
            </p>
          </div>
        </div>

        <Link to="/new" className="btn-primary px-4 py-2 text-[13.5px]">
          <Plus size={15} aria-hidden />
          New request
        </Link>
      </div>

      {/* SEARCH & FILTER TOOLBAR */}
      {!!list?.length && (
        <div className="animate-card-enter mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/85 bg-white/90 p-2.5 shadow-2xs backdrop-blur-md">
          <div className="relative min-w-[220px] flex-1 sm:max-w-sm">
            <Search
              size={15}
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400"
              aria-hidden
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search projects…"
              aria-label="Search projects"
              className="w-full rounded-xl border border-slate-200/80 bg-slate-50/70 py-1.5 pr-8 pl-9 text-[13.5px] text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
            />
            {search && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearch('')}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer text-slate-400 hover:text-slate-700"
              >
                <X size={14} aria-hidden />
              </button>
            )}
          </div>

          <div
            className="inline-flex items-center gap-1 rounded-xl bg-slate-100/90 p-1"
            role="group"
            aria-label="Filter projects"
          >
            {[
              { id: 'all' as const, label: 'All', count: list.length },
              {
                id: 'confirmed' as const,
                label: 'Has scope',
                count: list.filter((p) => p.summary.confirmed > 0).length,
              },
              {
                id: 'pending' as const,
                label: 'Needs reply',
                count: list.filter((p) => p.summary.confirmed === 0).length,
              },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`cursor-pointer rounded-lg px-3 py-1 text-[12.5px] font-semibold transition-all ${
                  filter === tab.id
                    ? 'bg-white text-slate-950 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                {tab.label}{' '}
                <span className="ml-0.5 text-[11.5px] font-medium text-slate-400 tabular-nums">
                  {tab.count}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* LOADING / ERROR / EMPTY */}
      {projects.isPending && (
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-44 animate-pulse rounded-2xl border border-slate-200/70 bg-white/80"
            />
          ))}
        </div>
      )}

      {projects.isError && !list && (
        <div className="card mt-6 p-6">
          <p className="text-[14.5px] text-slate-700">{errorMessage(projects.error)}</p>
          <button
            type="button"
            className="btn-secondary mt-3"
            onClick={() => void projects.refetch()}
          >
            Try again
          </button>
        </div>
      )}

      {list?.length === 0 && (
        <div className="animate-card-enter mt-8 flex flex-col items-center rounded-3xl border border-slate-200/85 bg-white/95 px-6 py-14 text-center shadow-sm">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 ring-1 ring-blue-200/70">
            <FolderKanban size={26} aria-hidden />
          </div>
          <h2 className="mt-4 text-[19px] font-bold text-slate-950">No projects saved yet</h2>
          <p className="mt-1.5 max-w-md text-[14px] text-slate-500">
            Paste any client email or WhatsApp message and BriefReady will lock quote-backed scope
            and prep your follow-up questions in seconds.
          </p>
          <Link to="/new" className="btn-primary mt-6 px-5 py-2.5 text-[14px]">
            Paste your first message
            <ArrowRight size={15} aria-hidden />
          </Link>
        </div>
      )}

      {/* RESPONSIVE 3-COLUMN PROJECT CARD GRID */}
      {!!list?.length && (
        <>
          {filtered.length === 0 ? (
            <div className="mt-8 rounded-2xl border border-dashed border-slate-300 bg-white/75 p-10 text-center">
              <p className="text-[14.5px] font-semibold text-slate-700">
                No projects match &ldquo;{search || filter}&rdquo;
              </p>
              <button
                type="button"
                className="btn-secondary mt-3 py-1.5 text-[13px]"
                onClick={() => {
                  setSearch('')
                  setFilter('all')
                }}
              >
                Reset filters
              </button>
            </div>
          ) : (
            <ul className="stagger-grid mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map((project) => (
                <ProjectCard
                  key={project.id}
                  project={project}
                  onDelete={() => setTarget(project)}
                />
              ))}
            </ul>
          )}

          {/* QUIET WORKSPACE FOOTER */}
          <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/75 pt-5 text-[12.5px] text-slate-500">
            <p>Projects are stored for this browser and auto-deleted after 30 days.</p>
            <button
              type="button"
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1 font-semibold text-slate-500 transition-colors hover:bg-rose-50 hover:text-rose-700"
              onClick={() => setTarget('all')}
            >
              <Trash2 size={13.5} aria-hidden />
              Delete everything
            </button>
          </div>
        </>
      )}

      <ConfirmAction
        open={target !== null}
        title={target === 'all' ? 'Delete everything?' : 'Delete this project?'}
        body={
          target === 'all'
            ? 'All your projects are removed permanently. This cannot be undone.'
            : `"${target?.title ?? ''}" is removed permanently. This cannot be undone.`
        }
        action={target === 'all' ? 'Delete everything' : 'Delete project'}
        busy={remove.isPending}
        onCancel={() => setTarget(null)}
        onConfirm={() => target && remove.mutate(target)}
      />
    </div>
  )
}

function ProjectCard({
  project,
  onDelete,
}: {
  project: ProjectListItem
  onDelete: () => void
}) {
  const { summary, state } = project
  const isAnalysing = state !== 'done' && state !== 'done_limited' && state !== 'failed'
  const isFailed = state === 'failed'
  const total = Math.max(1, summary.confirmed + summary.unclear + summary.missing)
  const confirmedPct = Math.round((summary.confirmed / total) * 100)
  const unclearPct = Math.round((summary.unclear / total) * 100)
  const missingPct = Math.max(0, 100 - confirmedPct - unclearPct)

  return (
    <li className="float-card group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200/85 bg-white/95 shadow-[0_8px_24px_-14px_rgba(37,99,235,0.12),0_1px_2px_rgba(15,23,42,0.04)] backdrop-blur-sm">
      {/* Top 3px Multi-Segment Scope Hairline */}
      <div className="flex h-[3px] w-full overflow-hidden bg-slate-100" aria-hidden>
        {!isAnalysing && !isFailed && (
          <>
            {confirmedPct > 0 && (
              <div className="h-full bg-emerald-500" style={{ width: `${confirmedPct}%` }} />
            )}
            {unclearPct > 0 && (
              <div className="h-full bg-amber-400" style={{ width: `${unclearPct}%` }} />
            )}
            {missingPct > 0 && (
              <div className="h-full bg-rose-300/75" style={{ width: `${missingPct}%` }} />
            )}
          </>
        )}
        {isAnalysing && <div className="shimmer-bar h-full w-full" />}
        {isFailed && <div className="h-full w-full bg-rose-500" />}
      </div>

      {/* Card Body */}
      <div className="p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {isAnalysing ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-bold text-blue-700">
                <Loader2 size={11} className="animate-spin" aria-hidden />
                Analysing
              </span>
            ) : isFailed ? (
              <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-700">
                Failed
              </span>
            ) : summary.confirmed > 0 ? (
              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 tabular-nums">
                {confirmedPct}% locked
              </span>
            ) : (
              <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                Needs reply
              </span>
            )}
            <span className="text-[11.5px] font-medium text-slate-400">
              {formatDate(project.created_at)}
            </span>
          </div>

          <button
            type="button"
            title={`Delete ${project.title}`}
            onClick={onDelete}
            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-slate-400 opacity-75 transition-all hover:bg-rose-50 hover:text-rose-600 group-hover:opacity-100"
          >
            <Trash2 size={14} aria-hidden />
            <span className="sr-only">Delete {project.title}</span>
          </button>
        </div>

        <Link
          to={`/p/${project.id}/review`}
          className="mt-3 block line-clamp-2 text-[16px] leading-snug font-bold tracking-tight text-slate-950 transition-colors hover:text-blue-600"
        >
          {project.title}
        </Link>

        {/* Quiet Color-Coded Scope Metrics */}
        {!isAnalysing && !isFailed ? (
          <div className="mt-3.5 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[12px] font-medium text-slate-500 tabular-nums">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden />
              <strong className="font-semibold text-slate-700">{summary.confirmed}</strong> confirmed
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-400" aria-hidden />
              <strong className="font-semibold text-slate-700">{summary.unclear}</strong> unclear
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-rose-400" aria-hidden />
              <strong className="font-semibold text-slate-700">{summary.missing}</strong> missing
            </span>
          </div>
        ) : (
          <p className="mt-3 text-[12.5px] text-slate-500">
            {isFailed
              ? 'Analysis failed — open to retry.'
              : 'Scanning quotes and gaps…'}
          </p>
        )}
      </div>

      {/* Card Footer: 1-Click Jump Tabs + Expiry */}
      <div className="flex items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/65 px-3.5 py-2.5">
        <div className="flex items-center gap-1">
          <Link
            to={`/p/${project.id}/review`}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[12px] font-semibold text-slate-600 transition-colors hover:bg-white hover:text-blue-700 hover:shadow-2xs"
          >
            <LayoutGrid size={12.5} aria-hidden />
            Review
          </Link>
          <Link
            to={`/p/${project.id}/reply`}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[12px] font-semibold text-slate-600 transition-colors hover:bg-white hover:text-blue-700 hover:shadow-2xs"
          >
            <MessageSquareText size={12.5} aria-hidden />
            Chat
          </Link>
          <Link
            to={`/p/${project.id}/brief`}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[12px] font-semibold text-slate-600 transition-colors hover:bg-white hover:text-blue-700 hover:shadow-2xs"
          >
            <FileText size={12.5} aria-hidden />
            Brief
          </Link>
        </div>

        <span
          title={`Auto-deleted in ${daysUntil(project.expires_at)} days`}
          className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 tabular-nums"
        >
          <Clock size={11} aria-hidden />
          {daysUntil(project.expires_at)}d
        </span>
      </div>
    </li>
  )
}
