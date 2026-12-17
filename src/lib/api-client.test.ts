import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AxiosError, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios'

const toastMocks = vi.hoisted(() => ({
  error: vi.fn(),
  warning: vi.fn(),
}))

vi.mock('sonner', () => ({
  toast: {
    error: toastMocks.error,
    warning: toastMocks.warning,
  },
}))

import apiClient, {
  authRedirect,
  resetUnauthorizedRedirectGuard,
} from './api-client'
import { API_ACTIVITY_EVENT } from './idle-timeout'
import { SERVICE_UNAVAILABLE_MESSAGE, TIMEOUT_ERROR_MESSAGE } from './validation-error'
import { useIdleDialogStore } from '@/stores/use-idle-dialog-store'
import { ROLE_CONFIGS, useRoleStore } from '@/stores/use-role-store'
import { queryClient } from '@/lib/query-client'

function invokeResponseErrorInterceptor(error: AxiosError): Promise<never> {
  const handlers = (
    apiClient.interceptors.response as unknown as {
      handlers: Array<{ rejected?: (err: AxiosError) => Promise<never> }>
    }
  ).handlers
  const active = handlers.find((h) => typeof h?.rejected === 'function')
  if (!active?.rejected) {
    throw new Error('Response error interceptor tidak ditemukan')
  }
  return active.rejected(error)
}

describe('apiClient BE #449 alignment (timeout & HTTP 503)', () => {
  beforeEach(() => {
    toastMocks.error.mockClear()
    toastMocks.warning.mockClear()
    useIdleDialogStore.getState().closeDialog()
  })

  afterEach(() => {
    useIdleDialogStore.getState().closeDialog()
    vi.unstubAllEnvs()
  })

  it('menggunakan default timeout 20000ms agar melampaui batas query normal BE #449', () => {
    expect(apiClient.defaults.timeout).toBe(20000)
  })

  it('meneruskan pesan aman HTTP 503 dari BE di mode produksi tanpa menimpanya', async () => {
    vi.stubEnv('DEV', false)

    const error = new AxiosError('Service Unavailable')
    error.config = {} as InternalAxiosRequestConfig
    error.response = {
      status: 503,
      data: {
        code: 503,
        status: 'LAYANAN SEDANG SIBUK',
        message: 'Server sedang sibuk: permintaan memakan waktu terlalu lama. Silakan ulangi.',
      },
    } as AxiosResponse

    await expect(invokeResponseErrorInterceptor(error)).rejects.toBe(error)

    expect(toastMocks.warning).toHaveBeenCalledTimes(1)
    expect(toastMocks.warning).toHaveBeenCalledWith(
      'Server sedang sibuk: permintaan memakan waktu terlalu lama. Silakan ulangi.'
    )
    expect(toastMocks.error).not.toHaveBeenCalled()
  })

  it('memakai fallback 503 ramah jika payload 503 berupa Blob mentah', async () => {
    vi.stubEnv('DEV', false)

    const error = new AxiosError('Request failed with status code 503')
    error.config = {} as InternalAxiosRequestConfig
    error.response = {
      status: 503,
      data: new Blob(['busy'], { type: 'application/json' }),
    } as AxiosResponse

    await expect(invokeResponseErrorInterceptor(error)).rejects.toBe(error)

    expect(toastMocks.warning).toHaveBeenCalledWith(SERVICE_UNAVAILABLE_MESSAGE)
  })

  it('tetap menyamarkan detail HTTP 500 di mode produksi dan menghormati skipToast', async () => {
    vi.stubEnv('DEV', false)

    const error500 = new AxiosError('Internal Server Error')
    error500.config = {} as InternalAxiosRequestConfig
    error500.response = {
      status: 500,
      data: { message: 'Detail internal' },
    } as AxiosResponse

    await expect(invokeResponseErrorInterceptor(error500)).rejects.toBe(error500)
    expect(toastMocks.error).toHaveBeenCalledWith(
      'Terjadi kendala pada server, silakan hubungi administrator'
    )

    toastMocks.warning.mockClear()
    const silent503 = new AxiosError('Busy', undefined, {
      skipToast: true,
    } as InternalAxiosRequestConfig)
    silent503.response = {
      status: 503,
      data: { message: 'Server sedang sibuk' },
    } as AxiosResponse

    await expect(invokeResponseErrorInterceptor(silent503)).rejects.toBe(silent503)
    expect(toastMocks.warning).not.toHaveBeenCalled()
  })

  it('menampilkan peringatan berbahasa Indonesia saat permintaan timeout', async () => {
    const timeoutErr = new AxiosError('timeout of 20000ms exceeded', 'ECONNABORTED')
    timeoutErr.config = {} as InternalAxiosRequestConfig

    await expect(invokeResponseErrorInterceptor(timeoutErr)).rejects.toBe(timeoutErr)
    expect(toastMocks.warning).toHaveBeenCalledWith(TIMEOUT_ERROR_MESSAGE)
  })

  it('membuka dialog idle (bukan redirect langsung) saat 401 idle dari server meski request silent, dan mengabaikan 401 non-idle', async () => {
    useRoleStore.getState().setRole('tu')
    useRoleStore.getState().setUserName('Rina TU')

    const idle401 = new AxiosError('Unauthorized')
    idle401.config = { silent: true } as unknown as InternalAxiosRequestConfig
    idle401.response = {
      status: 401,
      data: {
        message: 'Sesi berakhir karena tidak ada aktivitas selama 120 detik',
      },
    } as AxiosResponse

    await expect(invokeResponseErrorInterceptor(idle401)).rejects.toBe(idle401)
    expect(useIdleDialogStore.getState().open).toBe(true)
    expect(useIdleDialogStore.getState().holderName).toBe('Rina TU')
    expect(useIdleDialogStore.getState().roleLabel).toBe(ROLE_CONFIGS.tu.label)
    expect(toastMocks.error).not.toHaveBeenCalled()

    // Negatif: 401 non-idle ("Token telah dicabut") tidak memicu dialog idle
    useIdleDialogStore.getState().closeDialog()
    const revoked401 = new AxiosError('Unauthorized')
    revoked401.config = { silent: true } as unknown as InternalAxiosRequestConfig
    revoked401.response = {
      status: 401,
      data: { message: 'Token telah dicabut' },
    } as AxiosResponse

    await expect(invokeResponseErrorInterceptor(revoked401)).rejects.toBe(revoked401)
    expect(useIdleDialogStore.getState().open).toBe(false)
  })

  it('tidak memancarkan event aktivitas idle saat skipIdleActivity=true (background polling)', async () => {
    const reqHandlers = (
      apiClient.interceptors.request as unknown as {
        handlers: Array<{ fulfilled?: (cfg: InternalAxiosRequestConfig) => Promise<InternalAxiosRequestConfig> | InternalAxiosRequestConfig }>
      }
    ).handlers
    const resHandlers = (
      apiClient.interceptors.response as unknown as {
        handlers: Array<{ fulfilled?: (res: AxiosResponse) => AxiosResponse }>
      }
    ).handlers

    const reqFulfilled = reqHandlers.find((h) => typeof h?.fulfilled === 'function')?.fulfilled
    const resFulfilled = resHandlers.find((h) => typeof h?.fulfilled === 'function')?.fulfilled
    expect(reqFulfilled).toBeDefined()
    expect(resFulfilled).toBeDefined()

    const listener = vi.fn()
    window.addEventListener(API_ACTIVITY_EVENT, listener)
    try {
      const bgConfig = {
        url: '/api/katalog/menu',
        headers: {} as Record<string, string>,
        silent: true,
        skipIdleActivity: true,
      } as unknown as InternalAxiosRequestConfig
      await reqFulfilled!(bgConfig)
      resFulfilled!({ config: bgConfig, data: {} } as AxiosResponse)
      expect(listener).not.toHaveBeenCalled()
      expect(bgConfig.headers['X-Background-Poll']).toBe('true')

      const activeConfig = {
        url: '/api/kasir/transaksi',
        headers: {} as Record<string, string>,
      } as unknown as InternalAxiosRequestConfig
      await reqFulfilled!(activeConfig)
      resFulfilled!({ config: activeConfig, data: {} } as AxiosResponse)
      expect(listener).toHaveBeenCalledTimes(2)
      expect(activeConfig.headers['X-Background-Poll']).toBeUndefined()
    } finally {
      window.removeEventListener(API_ACTIVITY_EVENT, listener)
    }
  })

  it('tidak menimpa dialog idle timeout dengan redirect/toast saat 401 susulan muncul ketika popup sudah terbuka', async () => {
    useIdleDialogStore.getState().openDialog('Ahmad Kasir', 'Kasir')
    expect(useIdleDialogStore.getState().open).toBe(true)

    const followUp401 = new AxiosError('Unauthorized')
    followUp401.config = { url: '/api/katalog/menu' } as InternalAxiosRequestConfig
    followUp401.response = {
      status: 401,
      data: { message: 'Token tidak valid' },
    } as AxiosResponse

    await expect(invokeResponseErrorInterceptor(followUp401)).rejects.toBe(followUp401)
    expect(useIdleDialogStore.getState().open).toBe(true)
    expect(toastMocks.error).not.toHaveBeenCalled()
  })

  it('membersihkan cache react-query saat menerima respons 401 (#328)', async () => {
    queryClient.setQueryData(['kasir', 'menu'], [{ id: 1, nama: 'Nasi Goreng' }])
    expect(queryClient.getQueryData(['kasir', 'menu'])).toHaveLength(1)

    const err401 = new AxiosError('Unauthorized')
    err401.config = { url: '/api/katalog/menu', silent: true } as InternalAxiosRequestConfig
    err401.response = {
      status: 401,
      data: { message: 'Token kedaluwarsa' },
    } as AxiosResponse

    await expect(invokeResponseErrorInterceptor(err401)).rejects.toBe(err401)
    expect(queryClient.getQueryData(['kasir', 'menu'])).toBeUndefined()
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0)
  })

  it('menampilkan toast warning ramah dengan Retry-After pada HTTP 429 non-login', async () => {
    const rateErr = new AxiosError('Too Many Requests')
    rateErr.config = { url: '/api/stok/batch' } as InternalAxiosRequestConfig
    rateErr.response = {
      status: 429,
      headers: { 'Retry-After': '25' },
      data: { message: 'Terlalu banyak permintaan, coba lagi dalam 25 detik' },
    } as unknown as AxiosResponse

    await expect(invokeResponseErrorInterceptor(rateErr)).rejects.toBe(rateErr)
    expect(toastMocks.warning).toHaveBeenCalledWith(
      'Terlalu banyak permintaan, coba lagi dalam 25 detik'
    )

    toastMocks.warning.mockClear()
    const loginRateErr = new AxiosError('Too Many Requests')
    loginRateErr.config = { url: '/api/v1/auth/login' } as InternalAxiosRequestConfig
    loginRateErr.response = {
      status: 429,
      headers: { 'Retry-After': '30' },
      data: { message: 'Too Many Requests' },
    } as unknown as AxiosResponse

    await expect(invokeResponseErrorInterceptor(loginRateErr)).rejects.toBe(loginRateErr)
    expect(toastMocks.warning).not.toHaveBeenCalled()
  })

  it('mereset state auth in-memory pada respons 401 meskipun request silent', async () => {
    const { useAuthStore } = await import('@/stores/auth-store')
    useAuthStore.getState().auth.setAccessToken('active-token-xyz')
    expect(useAuthStore.getState().auth.accessToken).toBe('active-token-xyz')

    const silent401 = new AxiosError('Unauthorized')
    silent401.config = { url: '/api/pengaturan', silent: true } as InternalAxiosRequestConfig
    silent401.response = {
      status: 401,
      data: { message: 'Token tidak valid' },
    } as AxiosResponse

    await expect(invokeResponseErrorInterceptor(silent401)).rejects.toBe(silent401)
    expect(useAuthStore.getState().auth.accessToken).toBe('')
    expect(useAuthStore.getState().auth.user).toBeNull()
  })

  it('hanya menampilkan 1 toast dan 1 redirect saat beberapa request non-silent gagal 401 bersamaan', async () => {
    resetUnauthorizedRedirectGuard()
    const redirectSpy = vi.spyOn(authRedirect, 'toSignIn').mockImplementation(() => {})
    try {
      const make401 = (url: string) => {
        const err = new AxiosError('Unauthorized')
        err.config = { url } as InternalAxiosRequestConfig
        err.response = { status: 401, data: { message: 'Token dicabut' } } as AxiosResponse
        return err
      }

      await expect(invokeResponseErrorInterceptor(make401('/api/menu'))).rejects.toBeDefined()
      await expect(invokeResponseErrorInterceptor(make401('/api/stok'))).rejects.toBeDefined()

      expect(toastMocks.error).toHaveBeenCalledTimes(1)
      expect(redirectSpy).toHaveBeenCalledTimes(1)
    } finally {
      redirectSpy.mockRestore()
      resetUnauthorizedRedirectGuard()
    }
  })
})
