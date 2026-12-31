import { QueryClientProvider, type QueryClient } from '@tanstack/react-query'
import { createBrowserRouter, Navigate, RouterProvider, type RouteObject } from 'react-router'
import { ToastProvider } from '../components/ToastProvider'
import { BriefPage } from '../features/brief/BriefPage'
import { EstimatePage } from '../features/estimate/EstimatePage'
import { HomePage } from '../features/home/HomePage'
import { NewRequestPage } from '../features/home/NewRequestPage'
import { ProjectLayout } from '../features/project/ProjectLayout'
import { ProjectsPage } from '../features/projects/ProjectsPage'
import { RagPage } from '../features/rag/RagPage'
import { ReplyPage } from '../features/reply/ReplyPage'
import { ReviewPage } from '../features/review/ReviewPage'
import { Layout } from './Layout'
import { NotFound } from './NotFound'

const routes: RouteObject[] = [
  {
    element: <Layout />,
    children: [
      { path: '/', element: <HomePage /> },
      { path: '/new', element: <NewRequestPage /> },
      { path: '/projects', element: <ProjectsPage /> },
      { path: '/rag', element: <RagPage /> },
      {
        path: '/p/:id',
        element: <ProjectLayout />,
        children: [
          { path: 'review', element: <ReviewPage /> },
          { path: 'chat', element: <ReplyPage /> },
          { path: 'questions', element: <Navigate to="../reply" replace /> },
          { path: 'reply', element: <ReplyPage /> },
          { path: 'estimate', element: <EstimatePage /> },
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
