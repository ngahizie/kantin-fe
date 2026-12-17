/**
 * Mock API Adapter untuk Axios pada kantin-fe
 * Mengintersep request saat VITE_USE_MOCK=true sehingga tim frontend bisa mengembangkan UI
 * tanpa perlu menunggu backend berjalan.
 */
import type {
  AxiosInstance,
  AxiosResponse,
  InternalAxiosRequestConfig,
} from 'axios'
import { handleAuthKatalogRoutes } from './handlers/auth-katalog-handlers'
import { handleKartuRoutes } from './handlers/kartu-handlers'
import { handleKasirRoutes } from './handlers/kasir-handlers'
import { handleLaporanRoutes } from './handlers/laporan-handlers'
import { handlePengaturanRoutes } from './handlers/pengaturan-handlers'
import { handleStokRoutes } from './handlers/stok-handlers'
import { handleTuSiswaRoutes } from './handlers/tu-siswa-handlers'
import { createInitialMockState } from './mock-state'
import type {
  MockHttpResponse,
  MockRequestContext,
  MockResponseData,
  MockRouteHandler,
} from './mock-types'

export type { MockResponseData }

const MOCK_ROUTE_HANDLERS: MockRouteHandler[] = [
  handleAuthKatalogRoutes,
  handleKasirRoutes,
  handleKartuRoutes,
  handleTuSiswaRoutes,
  handleStokRoutes,
  handleLaporanRoutes,
  handlePengaturanRoutes,
]

function parseMockPayload(dataRaw: unknown): Record<string, unknown> {
  if (typeof dataRaw === 'string') {
    try {
      return JSON.parse(dataRaw) as Record<string, unknown>
    } catch {
      return {}
    }
  }
  if (typeof dataRaw === 'object' && dataRaw !== null) {
    return dataRaw as Record<string, unknown>
  }
  return {}
}

export function setupMockAdapter(axiosInstance: AxiosInstance) {
  const state = createInitialMockState()

  function handleMockRequest(
    url: string,
    method: string,
    dataRaw: unknown,
    params?: Record<string, unknown>,
    headers?: Record<string, unknown>
  ): MockHttpResponse | null {
    const ctx: MockRequestContext = {
      url,
      method,
      dataRaw,
      payload: parseMockPayload(dataRaw),
      params,
      headers,
    }

    for (const handler of MOCK_ROUTE_HANDLERS) {
      const result = handler(ctx, state)
      if (result) return result
    }

    return null
  }

  axiosInstance.interceptors.request.use(
    async (config: InternalAxiosRequestConfig) => {
      const url = config.url || ''
      const method = (config.method || 'get').toLowerCase()

      const mockResponse = handleMockRequest(
        url,
        method,
        config.data,
        config.params,
        config.headers
      )
      if (mockResponse) {
        config.adapter = async () => {
          await new Promise((r) => setTimeout(r, 150))
          if (mockResponse.status >= 200 && mockResponse.status < 300) {
            return {
              data: mockResponse.data,
              status: mockResponse.status,
              statusText: 'OK',
              headers: mockResponse.headers || {},
              config,
            } as AxiosResponse
          }
          const respData = mockResponse.data as MockResponseData
          const errMsg = respData?.message || 'Mock Error'
          const error = new Error(errMsg) as Error & {
            response?: {
              data: MockResponseData
              status: number
              statusText: string
              headers: Record<string, string>
              config: InternalAxiosRequestConfig
            }
          }
          error.response = {
            data: respData,
            status: mockResponse.status,
            statusText: 'Error',
            headers: {},
            config,
          }
          throw error
        }
      }

      return config
    }
  )
}
