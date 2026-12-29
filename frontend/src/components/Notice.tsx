import type { ReactNode } from 'react'

export function Notice({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-unclear bg-unclear-bg px-4 py-3">
      <div>{children}</div>
      {action}
    </div>
  )
}
