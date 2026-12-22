/**
 * Axios API Client untuk Kantin Cashless SKOOLIA
 * Dilengkapi dengan interceptor JWT token, error handling terpusat, dan Mock API adapter.
 */

import axios, {
  type AxiosError,
  type AxiosInstance,
  type InternalAxiosRequestConfig,
} from 'axios'

declare module 'axios' {
  export interface AxiosRequestConfig {
    silent?: boolean
    skipToast?: boolean
    skipForbiddenToast?: boolean
    skipIdleActivity?: boolean
  }
}
import { toast } from 'sonner'

import { getCookie, removeCookie } from '@/lib/cookies'
import { clearStoredAuthUser } from '@/lib/auth-storage'
import { queryClient } from '@/lib/query-client'
import {
  API_ACTIVITY_EVENT,
  isIdleTimeoutErrorMessage,
} from '@/lib/idle-timeout'
import {
  extractValidationMessage,
  getRateLimitMessage,
  isTimeoutError,
  SERVICE_UNAVAILABLE_MESSAGE,
  TIMEOUT_ERROR_MESSAGE,
} from '@/lib/validation-error'
import { useCartStore } from '@/stores/use-cart-store'
import {
  captureSessionHolder,
  useIdleDialogStore,
} from '@/stores/use-idle-dialog-store'

const baseURL = import.meta.env.VITE_API_URL || 'http://localhost:8082'
const useMock = import.meta.env.VITE_USE_MOCK === 'true'

let onUnauthorizedReset: (() => void) | null = null
let isRedirecting401 = false

export const authRedirect = {
  toSignIn: () => {
    window.location.href = '/sign-in'
  },
}

export function registerUnauthorizedResetHandler(handler: () => void) {
  onUnauthorizedReset = handler
}

export function resetUnauthorizedRedirectGuard() {
  isRedirecting401 = false
}

function shouldSkipIdleActivity(config?: {
  silent?: boolean
  skipIdleActivity?: boolean
  url?: string
}): boolean {
  return (
    Boolean(config?.skipIdleActivity) ||
    (Boolean(config?.silent) && Boolean(config?.url?.includes('/auth/me')))
  )
}

const apiClient: AxiosInstance = axios.create({
  baseURL,
  // Di atas plafon BE normal (#449: 5 dtk connection-timeout + 10 dtk statement_timeout)
  // agar respons 503 terstruktur dari server sempat diterima sebelum klien memutus koneksi.
  timeout: 20000,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
  withCredentials: true,
})

// Pasang Mock Adapter secara lazy hanya jika VITE_USE_MOCK=true agar bundle produksi bebas mock data
let mockReadyPromise: Promise<void> | null = null
if (useMock) {
  // eslint-disable-next-line no-console
  console.info('[Kantin-FE] Mock API Layer AKTIF (VITE_USE_MOCK=true).')
  mockReadyPromise = import('@/mocks/mock-adapter').then(({ setupMockAdapter }) => {
    setupMockAdapter(apiClient)
    setupMockAdapter(axios)
  })
} else if (import.meta.env.DEV) {
  // eslint-disable-next-line no-console
  console.info(`[Kantin-FE] Terhubung ke server backend: ${baseURL}`)
}

// Request Interceptor: Otomatis cantumkan Authorization Bearer token jika ada
apiClient.interceptors.request.use(
  async (config: InternalAxiosRequestConfig) => {
    if (mockReadyPromise) {
      await mockReadyPromise
    }
    // Jangan cantumkan header Authorization pada endpoint publik login/auth
    const isAuthEndpoint =
      config.url?.includes('/auth/login') ||
      config.url?.includes('/auth/signin')
    if (isAuthEndpoint) {
      if (config.headers) {
        delete config.headers.Authorization
      }
      return config
    }

    let token: string | null = null
    const cookieVal = getCookie('kantin_access_token')
    if (cookieVal) {
      try {
        token = JSON.parse(cookieVal)
      } catch {
        token = cookieVal
      }
    }
    if (!token) {
      token =
        (typeof localStorage !== 'undefined'
          ? localStorage.getItem('kantin_token')
          : null) ||
        (typeof sessionStorage !== 'undefined'
          ? sessionStorage.getItem('kantin_token')
          : null)
    }
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`
    }
    if (config.headers) {
      if (config.skipIdleActivity) {
        config.headers['X-Background-Poll'] = 'true'
      } else {
        delete config.headers['X-Background-Poll']
      }
    }
    if (!shouldSkipIdleActivity(config) && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(API_ACTIVITY_EVENT))
    }
    return config
  },
  (error) => Promise.reject(error)
)


// Response Interceptor: Tangani error umum (401, 403, 500) dan validasi (400)
apiClient.interceptors.response.use(
  (response) => {
    const cfg = response.config as
      | { silent?: boolean; skipIdleActivity?: boolean; url?: string }
      | undefined
    if (!shouldSkipIdleActivity(cfg) && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(API_ACTIVITY_EVENT))
    }
    return response
  },
  (error: AxiosError<{ message?: string; status?: string; validation?: unknown; title?: string }>) => {
    const status = error.response?.status
    const isBlobResponse =
      typeof Blob !== 'undefined' && error.response?.data instanceof Blob

    // Normalisasi error validasi backend (HTTP 400 dengan { code, message: "ERROR MAPPING", validation })
    if (error.response?.data && !isBlobResponse) {
      const valMsg = extractValidationMessage(error.response.data)
      if (valMsg && (error.response.data.message === 'ERROR MAPPING' || !error.response.data.message)) {
        error.response.data.message = valMsg
      }
    }

    const message =
      (!isBlobResponse ? error.response?.data?.message : undefined) ||
      error.message ||
      'Terjadi kesalahan sistem'
    const isSilent = Boolean(
      (error.config as { silent?: boolean; skipToast?: boolean } | undefined)?.silent ||
      (error.config as { silent?: boolean; skipToast?: boolean } | undefined)?.skipToast
    )
    const skipForbiddenToast = Boolean(
      (error.config as { skipForbiddenToast?: boolean } | undefined)?.skipForbiddenToast
    )

    if (status === 401) {
      const isOnAuthPage =
        typeof window !== 'undefined' &&
        (window.location.pathname.includes('/login') ||
          window.location.pathname.includes('/sign-in'))
      const isIdleTimeout = isIdleTimeoutErrorMessage(message)

      if (isIdleTimeout && !isOnAuthPage && !useIdleDialogStore.getState().open) {
        // Tangkap identitas & peran sebelum kredensial/storage dihapus
        const { holderName, roleLabel } = captureSessionHolder()
        useIdleDialogStore.getState().openDialog(holderName, roleLabel)
      }

      // Token expired atau unauthenticated - bersihkan auth (in-memory & storage), cache query, & keranjang kasir (issue #143, #328)
      onUnauthorizedReset?.()
      useCartStore.getState().clearCart()
      queryClient.clear()
      localStorage.removeItem('kantin_token')
      clearStoredAuthUser()
      sessionStorage.removeItem('kantin_token')
      removeCookie('kantin_access_token')

      // Untuk 401 non-idle (mis. token dicabut / JWT expired), langsung redirect sekali saja
      // kecuali bila dialog idle timeout sedang terbuka agar popup tetap bertahan sampai diklik Masuk Kembali.
      if (
        !isIdleTimeout &&
        !isSilent &&
        !isOnAuthPage &&
        !useIdleDialogStore.getState().open &&
        !isRedirecting401
      ) {
        isRedirecting401 = true
        toast.error('Sesi Anda telah berakhir, silakan login kembali')
        authRedirect.toSignIn()
      }
    } else if (status === 403) {
      if (!isSilent && !skipForbiddenToast) {
        toast.error('Anda tidak memiliki hak akses untuk aksi ini')
      }
    } else if (status === 429) {
      const isAuthLoginRequest = Boolean(
        error.config?.url?.includes('/auth/login')
      )
      if (!isSilent && !isAuthLoginRequest) {
        toast.warning(getRateLimitMessage(error))
      }
    } else if (status === 503) {
      // Kontrak BE #449: 503 berarti server/DB sibuk sementara dan transaksi idempoten aman diulang.
      // Pesan aman dari BE tetap diteruskan di mode produksi.
      if (!isSilent) {
        const rawBusyMsg =
          !isBlobResponse && typeof error.response?.data?.message === 'string'
            ? error.response.data.message.trim()
            : ''
        const busyMessage =
          rawBusyMsg && rawBusyMsg !== 'ERROR MAPPING'
            ? rawBusyMsg
            : SERVICE_UNAVAILABLE_MESSAGE
        toast.warning(busyMessage)
      }
    } else if (status && status >= 500) {
      if (!isSilent) {
        const safeMessage = import.meta.env.DEV
          ? `Kesalahan Server (${status}): ${message}`
          : 'Terjadi kendala pada server, silakan hubungi administrator'
        toast.error(safeMessage)
      }
    } else if (isTimeoutError(error)) {
      if (!isSilent) {
        toast.warning(TIMEOUT_ERROR_MESSAGE)
      }
    }

    return Promise.reject(error)
  }
)

export default apiClient
