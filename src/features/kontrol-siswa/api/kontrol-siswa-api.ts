import apiClient from '@/lib/api-client'

export const kontrolSiswaApi = {
  async getBulk(
    siswaIds: (number | string)[],
    config?: { silent?: boolean; skipToast?: boolean }
  ) {
    return apiClient.get('/api/kontrol-kartu/bulk', {
      params: { siswaIds: siswaIds.join(',') },
      ...config,
    })
  },

  async getBySiswaId(siswaId: number) {
    return apiClient.get(`/api/kontrol-kartu/${siswaId}`)
  },

  async setBlokirKartu(payload: {
    subjekTipe: 'SISWA'
    siswaId: number
    diblokir: boolean
    alasan: string
  }) {
    return apiClient.post('/api/kontrol-kartu/blokir', payload)
  },

  async setLimitHarian(payload: {
    subjekTipe: 'SISWA'
    siswaId: number
    nominal: number | null
  }) {
    return apiClient.put('/api/kontrol-kartu/limit-harian', payload)
  },

  async setBlokirItem(payload: {
    subjekTipe: 'SISWA'
    siswaId: number
    menuId?: number
    kategoriId?: number
    diblokir: boolean
  }) {
    return apiClient.post('/api/kontrol-kartu/blokir-item', payload)
  },
}
