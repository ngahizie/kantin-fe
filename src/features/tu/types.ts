import type { KartuSiswaMock } from '@/types/kantin'
import type { HasilMutasiSaldo } from '@/features/saldo-refund/types'
import { formatDateIso } from '@/lib/formatters'
import {
  getStoredTopupTransactions,
  type StatusSetoranKas,
} from './saldo-storage'

export type { HasilMutasiSaldo }

export interface TransaksiTopupDetail {
  id: string | number
  waktu: string
  siswa_nama: string
  siswa_info: string
  nominal: number
  penyetor: string
  referensi_id: string
}

export interface SetoranKasItem {
  id: string
  tanggal: string
  petugas_id: number
  petugas_nama: string
  petugas_nip?: string
  total_transaksi: number
  total_topup_siswa: number
  total_sistem: number
  uang_fisik: number | null
  selisih: number | null
  status: StatusSetoranKas
  catatan?: string
  bendahara_id?: number | null
  bendahara_nama?: string | null
  konfirmasi_pada?: string | null
  rincian_transaksi: TransaksiTopupDetail[]
}

export interface RawRekapTu {
  id?: string | number | null
  tanggal?: string | null
  petugasId?: number | null
  petugas_id?: number | null
  petugasNama?: string | null
  petugas_nama?: string | null
  petugasNip?: string | null
  petugas_nip?: string | null
  totalTopup?: number | null
  total_sistem?: number | null
  totalSistem?: number | null
  total_transaksi?: number | null
  totalTransaksi?: number | null
  total_topup_siswa?: number | null
  totalTopupSiswa?: number | null
  jumlahDisetor?: number | null
  uang_fisik?: number | null
  selisih?: number | null
  referensiId?: string | null
  referensi_id?: string | null
  status?: string | null
  catatan?: string | null
  bendaharaId?: number | null
  bendahara_id?: number | null
  bendaharaNama?: string | null
  bendahara_nama?: string | null
  konfirmasiPada?: string | null
  konfirmasi_pada?: string | null
  waktu?: string | null
  rincianTransaksi?: TransaksiTopupDetail[] | null
  rincian_transaksi?: TransaksiTopupDetail[] | null
  [key: string]: unknown
}

export const KNOWN_PETUGAS_MAP: Record<number, { nama: string; nip?: string }> = {
  1: { nama: 'Andika Pratama (Petugas TU 1)', nip: '198805122011011002' },
  2: { nama: 'Sri Wahyuni (Petugas TU)', nip: '199203152018012003' },
  6: { nama: 'Andika Pratama (TU Sekolah 2)', nip: '199008202015021004' },
}

/** Menentukan apakah status setoran kas sudah dikonfirmasi bendahara. */
export function isSetoranConfirmed(status?: string | null): boolean {
  const normalized = (status || '').trim().toUpperCase()
  return normalized === 'TERKONFIRMASI' || normalized === 'DIKONFIRMASI'
}

/** Menentukan apakah status setoran kas masih menunggu konfirmasi bendahara. */
export function isSetoranWaiting(status?: string | null): boolean {
  const normalized = (status || '').trim().toUpperCase()
  return normalized === 'MENUNGGU_KONFIRMASI' || normalized === 'MENUNGGU'
}

export function mapRekapSetoranTuItem(
  raw: RawRekapTu | null | undefined,
  fallbackDate?: string
): SetoranKasItem {
  if (!raw) {
    return {
      id: `SETOR-${(fallbackDate || '').replace(/-/g, '')}-unknown`,
      tanggal: fallbackDate || formatDateIso(new Date()),
      petugas_id: 0,
      petugas_nama: 'Petugas Tidak Diketahui',
      total_transaksi: 0,
      total_topup_siswa: 0,
      total_sistem: 0,
      uang_fisik: null,
      selisih: null,
      status: 'MENUNGGU_KONFIRMASI',
      rincian_transaksi: [],
    }
  }

  // Jika sudah merupakan format lengkap SetoranKasItem (misal mock data)
  if (
    raw.petugas_nama &&
    raw.id &&
    raw.total_sistem !== undefined &&
    raw.status
  ) {
    const item = raw as unknown as SetoranKasItem
    if (!item.rincian_transaksi || item.rincian_transaksi.length === 0) {
      const stored = getStoredTopupTransactions(item.tanggal, item.petugas_id)
      if (stored.length > 0) {
        return {
          ...item,
          rincian_transaksi: stored,
        }
      }
    }
    return item
  }

  const petugasId = Number(raw.petugasId ?? raw.petugas_id ?? 1)
  const tanggal = String(
    raw.tanggal ||
      fallbackDate ||
      formatDateIso(new Date())
  )
  const totalTopup = Number(
    raw.totalTopup ?? raw.total_sistem ?? raw.totalSistem ?? 0
  )
  const jumlahDisetor =
    raw.jumlahDisetor !== undefined && raw.jumlahDisetor !== null
      ? Number(raw.jumlahDisetor)
      : raw.uang_fisik !== undefined && raw.uang_fisik !== null
        ? Number(raw.uang_fisik)
        : null

  const rawStatus =
    typeof raw.status === 'string' ? raw.status.trim().toUpperCase() : ''
  const isConfirmed = Boolean(
    rawStatus === 'DIKONFIRMASI' ||
      rawStatus === 'TERKONFIRMASI' ||
      raw.referensiId ||
      raw.referensi_id ||
      (jumlahDisetor !== null && jumlahDisetor > 0)
  )
  const resolvedStatus: StatusSetoranKas = isConfirmed
    ? rawStatus === 'DIKONFIRMASI'
      ? 'DIKONFIRMASI'
      : 'TERKONFIRMASI'
    : rawStatus === 'MENUNGGU'
      ? 'MENUNGGU'
      : 'MENUNGGU_KONFIRMASI'

  let selisih: number | null = null
  if (jumlahDisetor !== null) {
    selisih = jumlahDisetor - totalTopup
  } else if (raw.selisih !== undefined && raw.selisih !== null) {
    // Di BE: selisih = totalTopup - jumlahDisetor (positif = kurang)
    // Di FE: selisih = uang_fisik - total_sistem (negatif = kurang)
    selisih = -Number(raw.selisih)
  }

  const id = String(
    raw.id ||
      raw.referensiId ||
      raw.referensi_id ||
      `SETOR-${tanggal.replace(/-/g, '')}-${petugasId}`
  )

  const knownPetugas = KNOWN_PETUGAS_MAP[petugasId]
  const petugasNama = String(
    raw.petugas_nama ||
      raw.petugasNama ||
      knownPetugas?.nama ||
      `Petugas TU #${petugasId}`
  )

  const petugasNip =
    (raw.petugas_nip ||
      raw.petugasNip ||
      knownPetugas?.nip) ||
    undefined

  const rawRincian: TransaksiTopupDetail[] = Array.isArray(raw.rincian_transaksi)
    ? raw.rincian_transaksi
    : Array.isArray(raw.rincianTransaksi)
      ? raw.rincianTransaksi
      : []

  // Ambil rincian dari storage mutasi top-up lokal jika backend tidak menyediakannya
  const storedTransactions = getStoredTopupTransactions(tanggal, petugasId)
  const rincianTransaksi: TransaksiTopupDetail[] =
    rawRincian.length > 0 ? rawRincian : storedTransactions

  const hitungTotalSiswa = rincianTransaksi.reduce(
    (sum, tx) => sum + (tx.nominal || 0),
    0
  )

  const totalTransaksi = Number(
    raw.total_transaksi ??
      raw.totalTransaksi ??
      (rincianTransaksi.length > 0 ? rincianTransaksi.length : 1)
  )

  const totalTopupSiswa = Number(
    raw.total_topup_siswa ??
      raw.totalTopupSiswa ??
      (hitungTotalSiswa > 0 ? hitungTotalSiswa : totalTopup)
  )

  return {
    id,
    tanggal,
    petugas_id: petugasId,
    petugas_nama: petugasNama,
    petugas_nip: petugasNip || undefined,
    total_transaksi: totalTransaksi,
    total_topup_siswa: totalTopupSiswa,
    total_sistem: totalTopup,
    uang_fisik: isConfirmed ? (jumlahDisetor ?? totalTopup) : null,
    selisih: isConfirmed ? (selisih ?? 0) : null,
    status: resolvedStatus,
    catatan:
      (raw.catatan ||
      (isConfirmed
        ? selisih === 0
          ? 'Uang fisik pas sesuai total sistem'
          : `Selisih kas ${selisih !== null && selisih < 0 ? 'kurang' : 'lebih'} dicatat dalam berita acara`
        : undefined)) || undefined,
    bendahara_id:
      raw.bendahara_id != null
        ? Number(raw.bendahara_id)
        : raw.bendaharaId != null
          ? Number(raw.bendaharaId)
          : isConfirmed
            ? 10
            : null,
    bendahara_nama:
      (raw.bendahara_nama ||
      raw.bendaharaNama ||
      (isConfirmed ? 'Bendahara Sekolah' : null)) || null,
    konfirmasi_pada:
      (raw.konfirmasi_pada || raw.konfirmasiPada || raw.waktu || null) || null,
    rincian_transaksi: rincianTransaksi,
  }
}


export interface RawInfoSiswa {
  siswaId?: number | string
  siswa_id?: number | string
  id?: number | string
  nis?: string
  nama?: string
  kelas?: string
  saldo?: number | string
  tidakAktif?: boolean
  tidak_aktif?: boolean
  uid?: string
  rfidUid?: string
  rfid_uid?: string
  fotoUrl?: string
  foto_url?: string
  limitHarian?: number | string
  limit_harian?: number | string
  belanjaHariIni?: number | string
  belanja_hari_ini?: number | string
  isBlocked?: boolean
  is_blocked?: boolean
  parentName?: string
  parent_name?: string
  parentPhone?: string
  parent_phone?: string
}

/**
 * Memetakan respons pencarian siswa backend (/api/siswa atau InfoSiswa)
 * ke bentuk KartuSiswaMock yang digunakan oleh komponen UI StudentSearchCard dan TopupTunaiPage.
 */
export function mapInfoSiswaToKartuSiswa(
  raw: RawInfoSiswa | null | undefined
): KartuSiswaMock {
  if (!raw) {
    return {
      siswa_id: 0,
      uid: 'UID-UNKNOWN',
      nis: '',
      nama: 'Siswa Tidak Diketahui',
      kelas: '-',
      foto_url: '',
      saldo: 0,
      limit_harian: 50000,
      belanja_hari_ini: 0,
      is_blocked: false,
    }
  }

  const siswaId = Number(raw.siswaId ?? raw.siswa_id ?? raw.id ?? 0)
  const nis = String(raw.nis ?? '')
  const isBlocked = Boolean(
    raw.isBlocked ?? raw.is_blocked ?? raw.tidakAktif ?? raw.tidak_aktif ?? false
  )

  return {
    siswa_id: siswaId,
    uid:
      raw.uid ||
      raw.rfidUid ||
      raw.rfid_uid ||
      (nis ? `UID-${nis}` : `UID-${siswaId}`),
    nis,
    nama: raw.nama ? String(raw.nama) : `Siswa #${siswaId}`,
    kelas: raw.kelas ? String(raw.kelas) : '-',
    foto_url: raw.foto_url || raw.fotoUrl || '',
    saldo: Number(raw.saldo ?? 0),
    limit_harian: Number(raw.limit_harian ?? raw.limitHarian ?? 50000),
    belanja_hari_ini: Number(raw.belanja_hari_ini ?? raw.belanjaHariIni ?? 0),
    is_blocked: isBlocked,
    parent_name: raw.parent_name || raw.parentName,
    parent_phone: raw.parent_phone || raw.parentPhone,
  }
}
