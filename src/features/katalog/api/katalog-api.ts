import apiClient from '@/lib/api-client'
import { notifyKatalogChanged } from '@/lib/katalog-sync'
import type { ApiResponse } from '@/lib/api-types'
import type {
  KategoriItem,
  MenuItem,
  KategoriFormValues,
  MenuFormValues,
  MenuUpdatePayload,
  UploadResponseData,
} from '../types'

interface KatalogRequestOptions {
  silent?: boolean
  skipIdleActivity?: boolean
}

export const katalogApi = {
  // --- KATEGORI ---
  async getKategoriList(
    hanyaAktif = false,
    requestOptions?: KatalogRequestOptions
  ): Promise<KategoriItem[]> {
    const res = await apiClient.get<ApiResponse<KategoriItem[]>>('/api/katalog/kategori', {
      params: { hanyaAktif },
      ...(requestOptions ?? {}),
    })
    return res.data.data || []
  },

  async createKategori(data: KategoriFormValues): Promise<KategoriItem> {
    const res = await apiClient.post<ApiResponse<KategoriItem>>('/api/katalog/kategori', {
      nama: data.nama,
      urutan: data.urutan ?? 0,
    })
    notifyKatalogChanged('kategori')
    return res.data.data
  },

  async updateKategori(id: number, data: KategoriFormValues): Promise<KategoriItem> {
    const res = await apiClient.put<ApiResponse<KategoriItem>>(`/api/katalog/kategori/${id}`, {
      nama: data.nama,
      urutan: data.urutan ?? 0,
      aktif: data.aktif,
    })
    notifyKatalogChanged('kategori')
    return res.data.data
  },

  async deleteKategori(id: number): Promise<void> {
    await apiClient.delete(`/api/katalog/kategori/${id}`)
    notifyKatalogChanged('kategori')
  },

  // --- MENU ---
  async getMenuList(
    kategoriId?: number,
    hanyaAktif = false,
    requestOptions?: KatalogRequestOptions
  ): Promise<MenuItem[]> {
    const res = await apiClient.get<ApiResponse<MenuItem[]>>('/api/katalog/menu', {
      params: {
        kategoriId: kategoriId || undefined,
        hanyaAktif,
      },
      ...(requestOptions ?? {}),
    })
    return res.data.data || []
  },

  async getMenuDetail(id: number): Promise<MenuItem> {
    const res = await apiClient.get<ApiResponse<MenuItem>>(`/api/katalog/menu/${id}`)
    return res.data.data
  },

  async createMenu(data: MenuFormValues): Promise<MenuItem> {
    const res = await apiClient.post<ApiResponse<MenuItem>>('/api/katalog/menu', {
      nama: data.nama,
      kodeBarcode: data.kodeBarcode?.trim() || null,
      kategoriId: data.kategoriId,
      hargaJual: data.hargaJual,
      satuan: data.satuan,
      fotoUrl: data.fotoUrl || null,
      stokMinimum: data.stokMinimum,
    })
    notifyKatalogChanged('menu')
    return res.data.data
  },

  async updateMenu(id: number, data: MenuFormValues | MenuUpdatePayload): Promise<MenuItem> {
    const res = await apiClient.put<ApiResponse<MenuItem>>(`/api/katalog/menu/${id}`, {
      nama: data.nama,
      ...(data.kodeBarcode !== undefined
        ? {
            kodeBarcode:
              data.kodeBarcode === null ? '' : String(data.kodeBarcode).trim(),
          }
        : {}),
      kategoriId: data.kategoriId ?? null,
      hargaJual: data.hargaJual,
      satuan: data.satuan || 'PCS',
      fotoUrl: data.fotoUrl || null,
      stokMinimum: data.stokMinimum,
      aktif: data.aktif,
    })
    notifyKatalogChanged('menu')
    return res.data.data
  },

  async deleteMenu(id: number): Promise<void> {
    await apiClient.delete(`/api/katalog/menu/${id}`)
    notifyKatalogChanged('menu')
  },

  // --- STORAGE / UPLOAD ---
  async uploadFoto(file: File, folder = 'menu'): Promise<UploadResponseData> {
    const formData = new FormData()
    formData.append('file', file)
    formData.append('folder', folder)

    const res = await apiClient.post<ApiResponse<UploadResponseData>>('/api/storage/upload', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    })
    return res.data.data
  },

  /** Helper untuk resolusi URL gambar (jika path relatif, arahkan ke file storage endpoint) */
  getImageUrl(pathOrUrl?: string | null): string {
    if (!pathOrUrl) return ''
    if (
      pathOrUrl.startsWith('http://') ||
      pathOrUrl.startsWith('https://') ||
      pathOrUrl.startsWith('data:') ||
      pathOrUrl.startsWith('blob:')
    ) {
      return pathOrUrl
    }
    // Jika path relatif (mis. "sekolah-1/menu/..."), gunakan relative path /api/storage/file
    // agar melewati proxy Vite (dev) / Nginx (prod) sehingga cookie sesi otomatis terkirim
    return `/api/storage/file?path=${encodeURIComponent(pathOrUrl)}`
  },
}
