import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router'
import { api } from '../../api/client'
import { errorMessage } from '../../api/errors'
import type { ProjectListItem } from '../../api/types'
import { ConfirmAction } from '../../components/ConfirmAction'
import { useAnnounce } from '../../components/toastContext'
import { daysUntil, formatDate } from '../../lib/labels'

export function ProjectsPage() {
  const queryClient = useQueryClient()
  const announce = useAnnounce()
  const projects = useQuery({ queryKey: ['projects'], queryFn: api.listProjects })
  const [target, setTarget] = useState<ProjectListItem | 'all' | null>(null)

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

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1>Projects</h1>
        {!!list?.length && (
          <Link to="/" className="btn-primary">
            New request
          </Link>
        )}
      </div>

      {projects.isPending && <p className="mt-6 text-muted">Loading…</p>}
      {projects.isError && !list && (
        <div className="mt-6">
          <p>{errorMessage(projects.error)}</p>
          <button type="button" className="btn-secondary mt-3" onClick={() => void projects.refetch()}>
            Try again
          </button>
        </div>
      )}
      {list?.length === 0 && (
        <div className="mt-6">
          <p>No projects yet. Paste a client message to start.</p>
          <Link to="/" className="btn-primary mt-4">
            Paste a message
          </Link>
        </div>
      )}
      {!!list?.length && (
        <>
          <ul className="mt-6">
            {list.map((project) => (
              <li key={project.id} className="row flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <Link to={`/p/${project.id}/review`} className="btn-text text-left">
                    {project.title}
                  </Link>
                  <p className="text-[13px] text-muted">
                    {formatDate(project.created_at)}. {describe(project)} Deleted in{' '}
                    {daysUntil(project.expires_at)} days.
                  </p>
                </div>
                <button type="button" className="btn-text" onClick={() => setTarget(project)}>
                  Delete<span className="sr-only"> {project.title}</span>
                </button>
              </li>
            ))}
          </ul>
          <button type="button" className="btn-secondary mt-8" onClick={() => setTarget('all')}>
            Delete everything
          </button>
        </>
      )}
      <p className="mt-4 text-[13px] text-muted">
        Projects are linked to this browser. Clearing cookies loses access.
      </p>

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

function describe({ state, summary }: ProjectListItem): string {
  if (state === 'failed') return 'Analysis failed.'
  if (state !== 'done' && state !== 'done_limited') return 'Analysing.'
  const counts = `${summary.confirmed} confirmed, ${summary.unclear} unclear, ${summary.missing} missing.`
  return state === 'done_limited' ? `Partial check. ${counts}` : counts
}
