import { QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './client'
import { ApiError } from './errors'
import type { ProjectDetail } from './types'

export const projectKey = (id: string) => ['project', id] as const

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: (count, error) => error instanceof ApiError && error.isTransient && count < 6,
        retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 15000),
        networkMode: 'always',
      },
      mutations: { networkMode: 'always' },
    },
  })
}

export function useProject(id: string) {
  return useQuery({ queryKey: projectKey(id), queryFn: () => api.getProject(id) })
}

/** Runs a change that returns the whole project and writes it straight into the cache. */
export function useChange(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    scope: { id: projectId },
    mutationFn: async (change: (latest: () => ProjectDetail) => Promise<ProjectDetail>) => {
      const latest = () => queryClient.getQueryData<ProjectDetail>(projectKey(projectId))!
      const next = await change(latest)
      await queryClient.cancelQueries({ queryKey: projectKey(projectId) })
      queryClient.setQueryData(projectKey(projectId), next)
      void queryClient.invalidateQueries({ queryKey: ['export', projectId] })
      void queryClient.invalidateQueries({ queryKey: ['estimate', projectId] })
      void queryClient.invalidateQueries({ queryKey: ['final-doc', projectId] })
      void queryClient.invalidateQueries({ queryKey: ['rag-documents'] })
      void queryClient.invalidateQueries({ queryKey: ['project-rag', projectId] })
      void queryClient.invalidateQueries({ queryKey: ['projects'] })
      return next
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 409) {
        void queryClient.invalidateQueries({ queryKey: projectKey(projectId) })
      }
    },
  })
}

export function findItem(project: ProjectDetail, itemId: string) {
  return (
    project.confirmed.find((item) => item.id === itemId) ??
    project.unclear.find((item) => item.id === itemId) ??
    project.missing.find((item) => item.id === itemId)
  )
}
