import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '../../api/client'
import { errorMessage } from '../../api/errors'
import { projectKey } from '../../api/queries'
import { useAnnounce } from '../../components/toastContext'

export function useRetry(projectId: string) {
  const queryClient = useQueryClient()
  const announce = useAnnounce()
  return useMutation({
    mutationFn: () => api.retry(projectId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: projectKey(projectId) }),
    onError: (error) => announce(errorMessage(error)),
  })
}
