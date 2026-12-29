import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { errorMessage } from '../api/errors'
import { copyText } from '../lib/clipboard'
import { Dialog } from './Dialog'
import { ToastContext, type Announce, type Copy, type ToastAction } from './toastContext'

interface Toast {
  id: number
  message: string
  action?: ToastAction
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null)
  const [manual, setManual] = useState<string | null>(null)

  const announce = useCallback<Announce>((message, action) => {
    setToast({ id: Date.now() + Math.random(), message, action })
  }, [])

  const copy = useCallback<Copy>(
    (label, getText) => {
      copyText(getText).then(
        (result) => {
          if (result.copied) announce(`${label} copied`)
          else setManual(result.text)
        },
        (error) => announce(`Not copied. ${errorMessage(error)}`),
      )
    },
    [announce],
  )

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), toast.action ? 10000 : 5000)
    return () => clearTimeout(timer)
  }, [toast])

  const value = useMemo(() => ({ announce, copy }), [announce, copy])

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-20 z-40 flex justify-center px-4 md:bottom-4">
        <div role="status" aria-live="polite">
          {toast && (
            <div className="pointer-events-auto flex items-center gap-4 rounded-lg bg-ink px-4 py-2 text-white shadow-lg">
              <span key={toast.id}>{toast.message}</span>
              {toast.action && (
                <button
                  type="button"
                  className="tap font-semibold underline"
                  onClick={() => {
                    toast.action!.run()
                    setToast(null)
                  }}
                >
                  {toast.action.label}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
      <Dialog open={manual !== null} onClose={() => setManual(null)} title="Copy this text">
        <p className="mb-3 text-muted">
          Your browser did not allow copying. The text is selected: press Ctrl+C, or ⌘C on a Mac.
        </p>
        <textarea
          className="field h-64"
          readOnly
          aria-label="Text to copy"
          value={manual ?? ''}
          ref={(node) => node?.select()}
        />
        <div className="mt-4 flex justify-end">
          <button type="button" className="btn-primary" onClick={() => setManual(null)}>
            Done
          </button>
        </div>
      </Dialog>
    </ToastContext.Provider>
  )
}
