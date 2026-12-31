import { AlertTriangle } from 'lucide-react'
import type { ReactNode } from 'react'

export function Notice({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="animate-card-enter flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-unclear/35 bg-unclear-bg px-4 py-3.5 shadow-xs">
      <div className="flex items-start gap-2.5">
        <AlertTriangle size={18} className="mt-0.5 flex-none text-unclear" aria-hidden />
        <div>{children}</div>
      </div>
      {action}
    </div>
  )
}
