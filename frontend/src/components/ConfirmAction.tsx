import { Dialog } from './Dialog'

export function ConfirmAction({
  open,
  title,
  body,
  action,
  busy,
  onCancel,
  onConfirm,
}: {
  open: boolean
  title: string
  body: string
  action: string
  busy?: boolean
  onCancel: () => void
  onConfirm: () => void
}) {
  return (
    <Dialog open={open} onClose={onCancel} title={title}>
      <p>{body}</p>
      <div className="mt-5 flex flex-wrap justify-end gap-3">
        <button type="button" className="btn-secondary" onClick={onCancel}>
          Cancel
        </button>
        <button type="button" className="btn-primary" disabled={busy} onClick={onConfirm}>
          {action}
        </button>
      </div>
    </Dialog>
  )
}
