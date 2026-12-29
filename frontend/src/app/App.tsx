import { QueryClientProvider, type QueryClient } from '@tanstack/react-query'
import { createBrowserRouter, RouterProvider, type RouteObject } from 'react-router'
import { ToastProvider } from '../components/ToastProvider'
import { BriefPage } from '../features/brief/BriefPage'
import { HomePage } from '../features/home/HomePage'
import { ProjectLayout } from '../features/project/ProjectLayout'
import { ProjectsPage } from '../features/projects/ProjectsPage'
import { QuestionsPage } from '../features/questions/QuestionsPage'
import { ReviewPage } from '../features/review/ReviewPage'
import { Layout } from './Layout'
import { NotFound } from './NotFound'

const routes: RouteObject[] = [
  {
    element: <Layout />,
    children: [
      { path: '/', element: <HomePage /> },
      { path: '/projects', element: <ProjectsPage /> },
      {
        path: '/p/:id',
        element: <ProjectLayout />,
        children: [
          { path: 'review', element: <ReviewPage /> },
          { path: 'questions', element: <QuestionsPage /> },
          { path: 'brief', element: <BriefPage /> },
        ],
      },
      { path: '*', element: <NotFound /> },
    ],
  },
]

const router = createBrowserRouter(routes)

export function App({ queryClient }: { queryClient: QueryClient }) {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </QueryClientProvider>
  )
}
