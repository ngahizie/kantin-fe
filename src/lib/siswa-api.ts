import apiClient from '@/lib/api-client'

interface SiswaQueryParams {
  q?: string
  batas?: number
  hanyaTidakAktif?: boolean
}

export const siswaApi = {
  async getList(
    params?: SiswaQueryParams,
    config?: { silent?: boolean; skipToast?: boolean }
  ) {
    return apiClient.get('/api/siswa', {
      params,
      ...config,
    })
  },

  async getSaldo(siswaId: number) {
    return apiClient.get('/api/saldo', {
      params: { siswaId },
    })
  },

  async getRfid(siswaId: number) {
    return apiClient.get(`/api/siswa/${siswaId}/rfid`)
  },
}
