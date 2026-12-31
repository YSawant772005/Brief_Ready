import { AlertCircle, CheckCircle2, Sparkles } from 'lucide-react'
import type { ReactNode } from 'react'

export function BuddyTip({
  title = 'Note —',
  children,
  action,
  tone = 'friendly',
}: {
  title?: string
  children: ReactNode
  action?: ReactNode
  tone?: 'friendly' | 'warn' | 'good'
}) {
  const border =
    tone === 'warn'
      ? 'border-amber-200/90 bg-amber-50/50'
      : tone === 'good'
        ? 'border-emerald-200/90 bg-emerald-50/45'
        : 'border-zinc-200 bg-zinc-50/80'

  const iconColor =
    tone === 'warn' ? 'text-unclear' : tone === 'good' ? 'text-confirmed' : 'text-zinc-500'

  return (
    <div
      className={`animate-card-enter float-card flex flex-wrap items-center gap-3 rounded-xl border px-4 py-3 text-[13.5px] leading-relaxed ${border}`}
    >
      <span className={`animate-buddy-float flex-none ${iconColor}`} aria-hidden>
        {tone === 'warn' ? (
          <AlertCircle size={16} />
        ) : tone === 'good' ? (
          <CheckCircle2 size={16} />
        ) : (
          <Sparkles size={15} />
        )}
      </span>
      <div className="min-w-0 flex-1 text-zinc-600">
        <span className="font-semibold text-zinc-950">{title}</span> {children}
      </div>
      {action && <div className="flex-none">{action}</div>}
    </div>
  )
}
