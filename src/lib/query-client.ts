import { AxiosError } from 'axios'
import { QueryCache, QueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { handleServerError } from '@/lib/handle-server-error'
import { isIdleTimeoutErrorMessage } from '@/lib/idle-timeout'
import { useIdleDialogStore } from '@/stores/use-idle-dialog-store'

/** Cek apakah 401 sudah ditangani dialog idle timeout agar tidak memicu auto-redirect / toast ganda. */
export function isHandledIdleSessionError(error: unknown): boolean {
  if (!(error instanceof AxiosError) || error.response?.status !== 401) {
    return false
  }
  if (useIdleDialogStore.getState().open) return true
  const data = error.response?.data as { message?: unknown } | undefined
  return isIdleTimeoutErrorMessage(data?.message)
}

type QueryErrorHandler = (error: unknown) => void

let onQueryErrorHandler: QueryErrorHandler | null = null

/** Daftarkan handler error global untuk QueryCache dari entrypoint aplikasi (menghindari import melingkar ke auth-store/router). */
export function setQueryErrorHandler(handler: QueryErrorHandler): void {
  onQueryErrorHandler = handler
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (failureCount, error) => {
        // eslint-disable-next-line no-console
        if (import.meta.env.DEV) console.log({ failureCount, error })

        if (failureCount >= 0 && import.meta.env.DEV) return false
        if (failureCount > 3 && import.meta.env.PROD) return false

        return !(
          error instanceof AxiosError &&
          [401, 403].includes(error.response?.status ?? 0)
        )
      },
      refetchOnWindowFocus: import.meta.env.PROD,
      staleTime: 10 * 1000, // 10s
    },
    mutations: {
      onError: (error) => {
        if (isHandledIdleSessionError(error)) return
        handleServerError(error)

        if (error instanceof AxiosError) {
          if (error.response?.status === 304) {
            toast.error('Content not modified!')
          }
        }
      },
    },
  },
  queryCache: new QueryCache({
    onError: (error) => {
      onQueryErrorHandler?.(error)
    },
  }),
})
