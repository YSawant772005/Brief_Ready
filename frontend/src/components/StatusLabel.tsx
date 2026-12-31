import { ArrowLeftRight, Check, Circle, CircleHelp } from 'lucide-react'

const STYLES = {
  confirmed: {
    label: 'Confirmed',
    icon: Check,
    className: 'bg-confirmed-bg text-confirmed ring-1 ring-confirmed/25',
  },
  unclear: {
    label: 'Unclear',
    icon: CircleHelp,
    className: 'bg-unclear-bg text-unclear ring-1 ring-unclear/25',
  },
  conflict: {
    label: 'Conflict',
    icon: ArrowLeftRight,
    className: 'bg-conflict-bg text-conflict ring-1 ring-conflict/25',
  },
  missing: {
    label: 'Missing',
    icon: Circle,
    className: 'bg-missing-bg text-missing ring-1 ring-missing/25',
  },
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
      className={`inline-flex flex-none items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-bold tracking-tight ${style.className}`}
    >
      <Icon size={12.5} aria-hidden />
      {label ?? style.label}
    </span>
  )
}

export function ToBeConfirmed({ colon = false }: { colon?: boolean }) {
  return (
    <span className="mr-2 inline-block rounded-full bg-unclear-bg px-2.5 py-0.5 text-[12px] font-bold text-unclear ring-1 ring-unclear/25">
      {colon ? 'To be confirmed:' : 'To be confirmed'}
    </span>
  )
}
