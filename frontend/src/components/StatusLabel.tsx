import { ArrowLeftRight, Check, Circle, CircleHelp } from 'lucide-react'

const STYLES = {
  confirmed: { label: 'Confirmed', icon: Check, className: 'bg-confirmed-bg text-confirmed' },
  unclear: { label: 'Unclear', icon: CircleHelp, className: 'bg-unclear-bg text-unclear' },
  conflict: { label: 'Conflict', icon: ArrowLeftRight, className: 'bg-conflict-bg text-conflict' },
  missing: { label: 'Missing', icon: Circle, className: 'bg-missing-bg text-missing' },
}

export function StatusLabel({
  status,
  label,
}: {
  status: keyof typeof STYLES
  label?: string
}) {
  const style = STYLES[status]
  const Icon = style.icon
  return (
    <span
      className={`inline-flex flex-none items-center gap-1 rounded px-2 py-px text-[13px] font-semibold ${style.className}`}
    >
      <Icon size={13} aria-hidden />
      {label ?? style.label}
    </span>
  )
}

export function ToBeConfirmed({ colon = false }: { colon?: boolean }) {
  return (
    <span className="mr-2 inline-block rounded bg-unclear-bg px-2 py-px text-[13px] font-semibold text-unclear">
      {colon ? 'To be confirmed:' : 'To be confirmed'}
    </span>
  )
}
