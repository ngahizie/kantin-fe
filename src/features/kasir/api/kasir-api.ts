import apiClient from '@/lib/api-client'
import { notifyKatalogChanged } from '@/lib/katalog-sync'
import type { ApiResponse } from '@/lib/api-types'
import type {
  TapTransaksiRequest,
  TapTransaksiData,
  TapBuyerInfo,
  MetodeBayarKasir,
  SesiKasirData,
  RekapSesiData,
  TutupSesiPayload,
  TransaksiSesiItem,
  InfoSaldoData,
} from '../types'

export * from '../types'

/**
 * Generate idempotency key unik (UUIDv4) untuk mencegah transaksi ganda (PRD §11.3)
 */
export function generateIdempotencyKey(): string {
  if (typeof crypto !== 'undefined') {
    if (typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID()
    }
    if (typeof crypto.getRandomValues === 'function') {
      const bytes = new Uint8Array(16)
      crypto.getRandomValues(bytes)
      bytes[6] = (bytes[6] & 0x0f) | 0x40
      bytes[8] = (bytes[8] & 0x3f) | 0x80
      const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
      return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
    }
  }
  throw new Error('Web Crypto API tidak tersedia untuk pembangkitan idempotency key')
}

interface RawTapPembeli {
  nama?: string
  kelas?: string | null
  nis?: string | null
  foto_url?: string | null
  fotoUrl?: string | null
  sisa_saldo?: number | null
  saldoSisa?: number | null
}

interface RawTapResponse {
  metodeBayar?: string
  metode_bayar?: string
  total?: number
  uangDiterima?: number | null
  uang_diterima?: number | null
  kembalian?: number | null
  pembeli?: RawTapPembeli
  nama?: string
  kelas?: string | null
  nis?: string | null
  fotoUrl?: string | null
  foto_url?: string | null
  saldoSisa?: number | null
  sisa_saldo?: number | null
  pendingId?: number | null
  pending_id?: number | null
  menungguKonfirmasi?: boolean
  menunggu_konfirmasi?: boolean
  sesiId?: number | null
  sesi_id?: number | null
  sesiKasirId?: number | null
  sesi_kasir_id?: number | null
  kasirId?: number | string | null
  kasir_id?: number | string | null
  petugasId?: number | string | null
  petugas_id?: number | string | null
  waktu?: string | null
  createdAt?: string | null
  created_at?: string | null
  transaksi_id?: number
  transaksiId?: number
  nomorStruk?: string | null
  nomor_struk?: string | null
  kodeStruk?: string | null
  kode_struk?: string | null
  nomorReferensi?: string | null
  titikKasir?: string | null
  titik_kasir?: string | null
  namaItem?: unknown[]
}

function mapTapResponse(
  raw: RawTapResponse,
  fallbackMetodeBayar: MetodeBayarKasir = 'SALDO',
  fallbackBuyerName?: string
): TapTransaksiData {
  if (!raw) return raw as unknown as TapTransaksiData

  const resMetodeRaw = String(
    raw.metodeBayar ?? raw.metode_bayar ?? fallbackMetodeBayar
  ).toUpperCase()
  const resMetodeBayar: MetodeBayarKasir =
    resMetodeRaw === 'TUNAI' ? 'TUNAI' : 'SALDO'

  const resTotal = Number(raw.total || 0)
  const rawUangDiterima = raw.uangDiterima ?? raw.uang_diterima
  const resUangDiterima =
    rawUangDiterima !== undefined && rawUangDiterima !== null
      ? Number(rawUangDiterima)
      : null

  // Pakai nilai kembalian langsung dari respons BE (jangan hitung lokal, Issue #170 / C.2e)
  const rawKembalian = raw.kembalian
  const resKembalian =
    rawKembalian !== undefined && rawKembalian !== null
      ? Number(rawKembalian)
      : null

  const rawSaldoSisa =
    raw.pembeli?.sisa_saldo ??
    raw.pembeli?.saldoSisa ??
    raw.saldoSisa ??
    raw.sisa_saldo
  const resSaldoSisa =
    resMetodeBayar === 'TUNAI' ||
    rawSaldoSisa === undefined ||
    rawSaldoSisa === null
      ? null
      : Number(rawSaldoSisa)

  const defaultBuyerName =
    fallbackBuyerName ||
    (resMetodeBayar === 'TUNAI' ? 'Tamu (tunai)' : 'Pembeli')

  const pembeli: TapBuyerInfo = {
    nama: raw.pembeli?.nama || raw.nama || defaultBuyerName,
    kelas: raw.pembeli?.kelas || raw.kelas || null,
    nis: raw.pembeli?.nis || raw.nis || null,
    foto_url:
      raw.pembeli?.foto_url ||
      raw.pembeli?.fotoUrl ||
      raw.fotoUrl ||
      raw.foto_url ||
      null,
    fotoUrl:
      raw.pembeli?.fotoUrl ||
      raw.pembeli?.foto_url ||
      raw.fotoUrl ||
      raw.foto_url ||
      null,
    sisa_saldo: resSaldoSisa,
    saldoSisa: resSaldoSisa,
  }

  const rawPendingId = raw.pendingId ?? raw.pending_id
  const pendingId =
    rawPendingId !== undefined && rawPendingId !== null
      ? Number(rawPendingId)
      : null

  const menungguKonfirmasi = Boolean(
    raw.menungguKonfirmasi ?? raw.menunggu_konfirmasi
  )

  const rawSesiId =
    raw.sesiId ?? raw.sesi_id ?? raw.sesiKasirId ?? raw.sesi_kasir_id
  const sesiId =
    rawSesiId !== undefined && rawSesiId !== null ? Number(rawSesiId) : null

  const rawKasirId =
    raw.kasirId ?? raw.kasir_id ?? raw.petugasId ?? raw.petugas_id
  const kasirId =
    rawKasirId !== undefined && rawKasirId !== null ? rawKasirId : null

  const rawWaktu = raw.waktu ?? raw.createdAt ?? raw.created_at ?? null
  const waktu = rawWaktu
    ? String(rawWaktu)
    : menungguKonfirmasi
      ? ''
      : new Date().toISOString()

  return {
    transaksi_id: Number(raw.transaksi_id || raw.transaksiId || 0),
    transaksiId: Number(raw.transaksiId || raw.transaksi_id || 0),
    nomorStruk:
      raw.nomorStruk ||
      raw.nomor_struk ||
      raw.kodeStruk ||
      raw.kode_struk ||
      raw.nomorReferensi ||
      null,
    titikKasir: raw.titikKasir || raw.titik_kasir || null,
    namaItem: Array.isArray(raw.namaItem)
      ? raw.namaItem.map(String)
      : undefined,
    total: resTotal,
    metodeBayar: resMetodeBayar,
    uangDiterima: resUangDiterima,
    kembalian: resKembalian,
    waktu,
    pembeli,
    menungguKonfirmasi,
    pendingId,
    sesiId,
    kasirId,
  }
}

export const kasirApi = {
  /**
   * Eksekusi transaksi kasir: Saldo (tap kartu RFID, PRD §6.2) atau Tunai tanpa kartu (Issue #165)
   */
  async prosesTap(data: TapTransaksiRequest): Promise<TapTransaksiData> {
    if (data.titikKasirId !== undefined && data.titikKasirId <= 0) {
      throw new Error('Titik kasir belum dipilih atau tidak valid')
    }
    const titikKasirId = data.titikKasirId ?? 1

    const metodeBayar: MetodeBayarKasir = data.metodeBayar ?? 'SALDO'
    const cleanUid = data.rfidUid ? data.rfidUid.trim().toUpperCase() : ''

    const payload: Record<string, unknown> = {
      metodeBayar,
      metode_bayar: metodeBayar,
      items: data.items.map((it) => ({
        menu_id: it.menuId,
        menuId: it.menuId,
        qty: it.qty,
      })),
      idempotency_key: data.idempotencyKey,
      idempotencyKey: data.idempotencyKey,
      titikKasirId,
    }

    if (metodeBayar === 'SALDO' || cleanUid) {
      payload.kartu_uid = cleanUid
      payload.rfidUid = cleanUid
    }

    if (metodeBayar === 'TUNAI') {
      const uangDiterima = Number(data.uangDiterima ?? 0)
      payload.uangDiterima = uangDiterima
      payload.uang_diterima = uangDiterima
      if (data.namaPembeli?.trim()) {
        payload.namaPembeli = data.namaPembeli.trim()
      }
    }

    if (data.izinkanStokMinus === true) {
      payload.izinkanStokMinus = true
      if (data.alasanStokMinus?.trim()) {
        payload.alasanStokMinus = data.alasanStokMinus.trim().slice(0, 200)
      }
    }

    const res = await apiClient.post<ApiResponse<RawTapResponse>>(
      '/api/kasir/tap',
      payload
    )
    const defaultBuyerName =
      metodeBayar === 'TUNAI'
        ? data.namaPembeli?.trim() || 'Tamu (tunai)'
        : 'Pembeli'
    const mapped = mapTapResponse(res.data?.data, metodeBayar, defaultBuyerName)
    if (!mapped.menungguKonfirmasi) {
      notifyKatalogChanged('kasir')
    }
    return mapped
  },

  /**
   * Konfirmasi tap yang menunggu persetujuan petugas (PRD §6.1, Issue #220).
   * Di sini barulah saldo siswa & stok menu dipotong oleh backend.
   */
  async konfirmasiTap(pendingId: number): Promise<TapTransaksiData> {
    const res = await apiClient.post<ApiResponse<RawTapResponse>>(
      `/api/kasir/tap/${pendingId}/konfirmasi`
    )
    notifyKatalogChanged('kasir')
    return mapTapResponse(res.data?.data, 'SALDO', 'Pembeli')
  },

  /**
   * Batalkan tap yang menunggu konfirmasi (PRD §6.1, Issue #220).
   * Tidak ada transaksi yang dicatat dan saldo/stok tetap utuh.
   */
  async batalTap(pendingId: number): Promise<void> {
    await apiClient.post(`/api/kasir/tap/${pendingId}/batal`)
  },

  /**
   * Ambil daftar tap yang masih menunggu konfirmasi petugas (PRD §6.1, Issue #220).
   */
  async getTapMenunggu(): Promise<TapTransaksiData[]> {
    const res = await apiClient.get<ApiResponse<RawTapResponse[]>>(
      '/api/kasir/tap/menunggu'
    )
    const list = res.data?.data || []
    return list.map((item) => mapTapResponse(item, 'SALDO', 'Pembeli'))
  },

  /**
   * Refund (pembatalan) transaksi kasir dengan alasan dan kode struk wajib (PRD §6.3, BE #292)
   */
  async refundTransaksi(
    transaksiId: number,
    alasan: string,
    kodeStruk: string
  ): Promise<void> {
    if (!kodeStruk || !kodeStruk.trim()) {
      throw new Error('Kode struk wajib diisi untuk melakukan pembatalan transaksi')
    }
    await apiClient.post(`/api/kasir/transaksi/${transaksiId}/refund`, {
      alasan: alasan.trim(),
      kodeStruk: kodeStruk.trim(),
    })
    notifyKatalogChanged('kasir')
  },

  /**
   * Buka sesi kasir atau ambil sesi terbuka hari ini (PRD §6.4, Issue #5)
   */
  async bukaSesi(titikKasirId?: number): Promise<SesiKasirData> {
    const res = await apiClient.post<ApiResponse<SesiKasirData>>(
      '/api/kasir/sesi/buka',
      titikKasirId ? { titikKasirId } : {}
    )
    return res.data?.data
  },

  /**
   * Ambil sesi kasir aktif saat ini (PRD §6.4)
   */
  async getSesiAktif(titikKasirId?: number): Promise<SesiKasirData> {
    const res = await apiClient.get<ApiResponse<SesiKasirData>>(
      '/api/kasir/sesi/aktif',
      { params: { titikKasirId } }
    )
    return res.data?.data
  },

  /**
   * Pratinjau rekapitulasi sesi kasir (bruto, void, bersih) (PRD §6.4, Issue #5)
   */
  async getRekapSesi(sesiId: number): Promise<RekapSesiData> {
    const res = await apiClient.get<ApiResponse<RekapSesiData>>(
      `/api/kasir/sesi/${sesiId}/rekap`
    )
    return res.data?.data
  },

  /**
   * Tutup sesi kasir harian dan kunci transaksi (PRD §6.4, Issue #5)
   */
  async tutupSesi(
    sesiId: number,
    payload?: TutupSesiPayload
  ): Promise<SesiKasirData> {
    const res = await apiClient.post<ApiResponse<SesiKasirData>>(
      `/api/kasir/sesi/${sesiId}/tutup`,
      payload || {}
    )
    return res.data?.data
  },

  /**
   * Ambil daftar transaksi sesi kasir hari ini (Issue #5, C.2e)
   */
  async getRiwayatTransaksiSesi(sesiId?: number): Promise<TransaksiSesiItem[]> {
    const res = await apiClient.get<ApiResponse<TransaksiSesiItem[]>>(
      '/api/kasir/transaksi/sesi',
      { params: { sesiId } }
    )
    const rows = res.data?.data || []
    return rows.map((row) => {
      const raw = row as TransaksiSesiItem & {
        metode_bayar?: string
        uang_diterima?: number | null
      }
      const metodeRaw = String(
        raw.metodeBayar ?? raw.metode_bayar ?? 'SALDO'
      ).toUpperCase()
      const metodeBayar: MetodeBayarKasir =
        metodeRaw === 'TUNAI' ? 'TUNAI' : 'SALDO'
      const rawUang = raw.uangDiterima ?? raw.uang_diterima
      const uangDiterima =
        rawUang !== undefined && rawUang !== null ? Number(rawUang) : null
      const kembalian =
        raw.kembalian !== undefined && raw.kembalian !== null
          ? Number(raw.kembalian)
          : null
      return {
        ...row,
        metodeBayar,
        uangDiterima,
        kembalian,
      }
    })
  },

  /**
   * Cek saldo dan status kartu siswa berdasarkan UID kartu RFID
   */
  async cekSaldo(rfidUid: string): Promise<InfoSaldoData> {
    const uid = rfidUid.trim().toUpperCase()
    if (!uid) {
      throw new Error('Nomor UID kartu RFID wajib diisi.')
    }

    interface CekKartuResponse {
      nomorKartu?: string | null
      subjekTipe?: string | null
      siswaId?: number | null
      nama?: string | null
      kelas?: string | null
      fotoUrl?: string | null
      saldo?: number
      belanjaHariIni?: number
      limitHarian?: number | null
      sisaLimit?: number | null
      diblokir?: boolean
      bisaBelanja?: boolean
      waktuCek?: string | null
    }

    const res = await apiClient
      .get<ApiResponse<CekKartuResponse>>(
        `/api/kasir/kartu/${encodeURIComponent(uid)}`,
        {
          silent: true,
          skipToast: true,
        }
      )
      .catch((err: unknown) => {
        const axiosErr = err as {
          response?: { status?: number; data?: { message?: string } }
        }
        const backendMsg = axiosErr.response?.data?.message
        if (backendMsg) {
          throw Object.assign(new Error(backendMsg), { cause: err })
        }
        if (axiosErr.response?.status === 404) {
          throw Object.assign(
            new Error('Kartu tidak dikenali. Periksa kembali nomor UID kartu.'),
            { cause: err }
          )
        }
        if (err instanceof Error) {
          throw err
        }
        throw Object.assign(
          new Error('Gagal memeriksa kartu. Periksa kembali nomor UID kartu.'),
          { cause: err }
        )
      })

    const raw = res.data?.data
    if (!raw) {
      throw new Error('Kartu tidak dikenali. Periksa kembali nomor UID kartu.')
    }

    return {
      id: raw.siswaId ?? undefined,
      nis: null,
      nama: raw.nama || 'Siswa',
      kelas: raw.kelas ?? null,
      fotoUrl: raw.fotoUrl ?? null,
      saldo: Number(raw.saldo ?? 0),
      status: raw.diblokir ? 'BLOCKED' : 'ACTIVE',
      uid: raw.nomorKartu || uid.toUpperCase(),
      belanjaHariIni:
        typeof raw.belanjaHariIni === 'number' ? raw.belanjaHariIni : undefined,
      limitHarian: raw.limitHarian ?? null,
      sisaLimit: raw.sisaLimit ?? null,
      bisaBelanja:
        typeof raw.bisaBelanja === 'boolean' ? raw.bisaBelanja : !raw.diblokir,
    }
  },
}
