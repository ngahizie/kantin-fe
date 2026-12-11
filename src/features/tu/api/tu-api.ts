import apiClient from '@/lib/api-client'
import type { LaporanFilterParams } from '@/features/laporan/types'
import type { HasilMutasiSaldo } from '../types'

export const tuApi = {
  async topupSaldo(payload: {
    subjekTipe: 'SISWA'
    siswaId: number
    nominal: number
    penyetor: string
    referensiId: string
  }) {
    return apiClient.post<{ data: HasilMutasiSaldo }>('/api/saldo/topup', payload)
  },

  async getRekapSetoran(
    params?: LaporanFilterParams | Record<string, unknown>,
    config?: { silent?: boolean; skipToast?: boolean }
  ) {
    return apiClient.get('/api/saldo/setoran-tu/rekap', {
      ...(params ? { params } : {}),
      ...config,
    })
  },

  async konfirmasiSetoran(payload: Record<string, unknown>) {
    return apiClient.post('/api/saldo/setoran-tu', payload)
  },
}
