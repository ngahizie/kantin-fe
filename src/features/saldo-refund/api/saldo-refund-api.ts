import apiClient from '@/lib/api-client'

export const saldoRefundApi = {
  async getKoreksiList(params?: { ukuran?: number }) {
    return apiClient.get('/api/saldo/koreksi', { params })
  },

  async getSesiTutupTransaksiList(params?: { ukuran?: number }) {
    return apiClient.get('/api/kasir/transaksi/sesi-tutup', {
      params,
      silent: true,
    })
  },

  async koreksiTransaksiKasir(
    transaksiId: string | number,
    payload: {
      alasan: string
      kodeStruk: string
      referensiId?: string
    }
  ) {
    return apiClient.post(`/api/kasir/transaksi/${transaksiId}/koreksi`, payload)
  },

  async createKoreksiSaldo(payload: Record<string, unknown>) {
    return apiClient.post('/api/saldo/koreksi', payload)
  },

  async getRefundKandidat(params?: { hanyaTidakAktif?: boolean }) {
    return apiClient.get('/api/saldo/refund/kandidat', { params })
  },

  async submitRefund(payload: Record<string, unknown>) {
    return apiClient.post('/api/saldo/refund', payload)
  },

  async uploadBuktiRefund(file: File) {
    const formData = new FormData()
    formData.append('file', file)
    return apiClient.post('/api/storage/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
  },
}
