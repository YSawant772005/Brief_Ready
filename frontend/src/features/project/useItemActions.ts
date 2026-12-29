import { api } from '../../api/client'
import { errorMessage } from '../../api/errors'
import { findItem, useChange } from '../../api/queries'
import type { ItemBase, ProjectDetail } from '../../api/types'
import { useAnnounce } from '../../components/toastContext'

export function useItemActions(projectId: string) {
  const change = useChange(projectId)
  const announce = useAnnounce()
  const failed = (error: unknown) => announce(`Not saved. ${errorMessage(error)}`)

  // The version is read when the change runs, after any change queued before it.
  const version = (latest: () => ProjectDetail, itemId: string) =>
    findItem(latest(), itemId)?.version ?? 0

  const setDismissed = (itemId: string, dismissed: boolean) =>
    change.mutateAsync((latest) =>
      api.updateItem(itemId, { version: version(latest, itemId), dismissed }),
    )

  const restore = (itemId: string) =>
    setDismissed(itemId, false).then(() => announce('Restored'), failed)

  return {
    restore,
    dismiss: (item: ItemBase) =>
      setDismissed(item.id, true).then(
        () => announce('Dismissed', { label: 'Undo', run: () => void restore(item.id) }),
        failed,
      ),
    reopen: (itemId: string) =>
      change
        .mutateAsync((latest) => api.reopenItem(itemId, version(latest, itemId)))
        .then(() => announce('Confirmation undone'), failed),
    saveText: (itemId: string, text: string | null, seen: number) =>
      change.mutateAsync(() => api.updateItem(itemId, { version: seen, user_text: text })),
    restoreText: (itemId: string) =>
      change
        .mutateAsync((latest) =>
          api.updateItem(itemId, { version: version(latest, itemId), user_text: null }),
        )
        .then(() => announce('Original restored'), failed),
    setDone: (itemId: string, done: boolean) =>
      change.mutateAsync((latest) =>
        api.updateItem(itemId, { version: version(latest, itemId), done }),
      ),
  }
}

export type ItemActions = ReturnType<typeof useItemActions>
