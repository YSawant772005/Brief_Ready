import { QueryClientProvider, useQuery } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router'
import { createQueryClient, projectKey } from '../api/queries'
import type { ProjectDetail } from '../api/types'
import { ToastProvider } from '../components/ToastProvider'

/** Renders a screen that follows the cached project, as the real routes do. */
export function renderProject(
  project: ProjectDetail,
  screen: (project: ProjectDetail) => ReactNode,
) {
  const client = createQueryClient()
  client.setQueryData(projectKey(project.id), project)
  function Live() {
    const { data } = useQuery<ProjectDetail>({
      queryKey: projectKey(project.id),
      queryFn: () => project,
      staleTime: Infinity,
    })
    return data ? screen(data) : null
  }
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <MemoryRouter>
          <Live />
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  )
}
