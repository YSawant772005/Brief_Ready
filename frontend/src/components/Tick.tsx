import { useState } from 'react'
import { errorMessage } from '../api/errors'
import { useAnnounce } from './toastContext'

export function Tick({
  checked,
  label,
  onChange,
}: {
  checked: boolean
  label: string
  onChange: (checked: boolean) => Promise<unknown>
}) {
  const [pending, setPending] = useState<boolean | null>(null)
  const announce = useAnnounce()
  return (
    <label className="tap flex flex-none items-start justify-center pt-0.5">
      <input
        type="checkbox"
        aria-label={label}
        checked={pending ?? checked}
        onChange={(event) => {
          setPending(event.target.checked)
          onChange(event.target.checked)
            .catch((error) => announce(`Not saved. ${errorMessage(error)}`))
            .finally(() => setPending(null))
        }}
      />
    </label>
  )
}
