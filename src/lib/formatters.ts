/**
 * Helper format mata uang dan tanggal untuk Kantin SKOOLIA
 */

export const DEFAULT_TIMEZONE = 'Asia/Jakarta'

/**
 * Format integer rupiah ke string representasi mata uang IDR
 * Contoh: 25000 -> "Rp 25.000"
 */
export function formatRupiah(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || isNaN(amount)) {
    return 'Rp 0'
  }
  const formatter = new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })
  if (amount < 0) {
    return `-${formatter.format(Math.abs(amount))}`
  }
  return formatter.format(amount)
}

/**
 * Format angka ribuan biasa (tanpa prefix Rp)
 * Contoh: 1500 -> "1.500"
 */
export function formatNumber(
  val: number | null | undefined,
  options?: Intl.NumberFormatOptions
): string {
  if (val === null || val === undefined || isNaN(val)) {
    return '0'
  }
  return new Intl.NumberFormat('id-ID', options).format(val)
}

/**
 * Format angka stok untuk tampilan katalog & inventaris (C.1):
 * stok negatif menampilkan `-3 (perlu opname)` alih-alih angka biasa.
 */
export function formatStokDisplay(stok: number | null | undefined): string {
  const num = stok ?? 0
  if (num < 0) {
    return `${formatNumber(num)} (perlu opname)`
  }
  return formatNumber(num)
}

function parseValidDate(date: string | Date | null | undefined): Date | null {
  if (!date) return null
  const d = typeof date === 'string' ? new Date(date) : date
  if (isNaN(d.getTime())) return null
  return d
}

interface DateTimeParts {
  day: string
  month: string
  year: string
  hour: string
  minute: string
}

function getDateTimeParts(date: Date, timeZone = DEFAULT_TIMEZONE): DateTimeParts {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
  const parts = formatter.formatToParts(date)
  const map: Record<string, string> = {}
  for (const part of parts) {
    map[part.type] = part.value
  }
  const hour = map.hour === '24' ? '00' : map.hour || '00'
  return {
    day: map.day || '01',
    month: map.month || '01',
    year: map.year || '1970',
    hour,
    minute: map.minute || '00',
  }
}

/**
 * Format tanggal dan waktu ke pola baku "DD/MM/YYYY HH:mm"
 * Terkunci di zona waktu Asia/Jakarta (WIB)
 * Contoh: "09/11/2026 14:30"
 */
export function formatDateTime(
  date: string | Date | null | undefined,
  timeZone = DEFAULT_TIMEZONE
): string {
  const d = parseValidDate(date)
  if (!d) return '-'
  const { day, month, year, hour, minute } = getDateTimeParts(d, timeZone)
  return `${day}/${month}/${year} ${hour}:${minute}`
}

/**
 * Format tanggal ke pola baku "DD/MM/YYYY"
 * Terkunci di zona waktu Asia/Jakarta (WIB)
 * Contoh: "09/11/2026"
 */
export function formatDate(
  date: string | Date | null | undefined,
  timeZone = DEFAULT_TIMEZONE
): string {
  const d = parseValidDate(date)
  if (!d) return '-'
  const { day, month, year } = getDateTimeParts(d, timeZone)
  return `${day}/${month}/${year}`
}

/**
 * Format tanggal ke format ISO YYYY-MM-DD
 * Terkunci di zona waktu Asia/Jakarta (WIB)
 * Contoh: "2026-11-09"
 */
export function formatDateIso(
  date: string | Date | null | undefined,
  timeZone = DEFAULT_TIMEZONE
): string {
  const d = parseValidDate(date)
  if (!d) return '-'
  const { day, month, year } = getDateTimeParts(d, timeZone)
  return `${year}-${month}-${day}`
}

/**
 * Format waktu ke pola baku "HH:mm" (24 jam)
 * Terkunci di zona waktu Asia/Jakarta (WIB)
 * Contoh: "14:30"
 */
export function formatTime(
  date: string | Date | null | undefined,
  timeZone = DEFAULT_TIMEZONE
): string {
  const d = parseValidDate(date)
  if (!d) return '-'
  const { hour, minute } = getDateTimeParts(d, timeZone)
  return `${hour}:${minute}`
}

/**
 * Normalisasi string waktu mentah ("HH:mm:ss" atau "HH:mm") ke tampilan "HH:mm" tanpa detik.
 * Contoh: "23:59:00" -> "23:59", "08:05:45" -> "08:05"
 */
export function formatTimeString(
  timeStr: string | null | undefined,
  fallback = '-'
): string {
  if (!timeStr) return fallback
  const trimmed = timeStr.trim()
  const match = /^([01]?\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/.exec(trimmed)
  if (!match) return fallback
  return `${match[1].padStart(2, '0')}:${match[2]}`
}

/**
 * Dapatkan penanda zona waktu Indonesia (WIB, WITA, WIT)
 * Default terkunci di WIB untuk konsistensi sekolah
 */
export function getTimezoneSuffix(timeZone = DEFAULT_TIMEZONE): 'WIB' | 'WITA' | 'WIT' {
  if (timeZone.includes('Jayapura') || timeZone.includes('East_Indonesia')) {
    return 'WIT'
  }
  if (
    timeZone.includes('Makassar') ||
    timeZone.includes('Ujung_Pandang') ||
    timeZone.includes('Bali') ||
    timeZone.includes('Denpasar') ||
    timeZone.includes('Manado') ||
    timeZone.includes('Banjarmasin') ||
    timeZone.includes('Balikpapan') ||
    timeZone.includes('Samarinda') ||
    timeZone.includes('Mataram') ||
    timeZone.includes('Kupang') ||
    timeZone.includes('Central_Indonesia')
  ) {
    return 'WITA'
  }
  return 'WIB'
}

/**
 * Format jam dan menit dengan penanda zona waktu (WIB/WITA/WIT)
 * Contoh: "14.30 WIB"
 */
export function formatTimeWithZone(
  date: string | Date | null | undefined,
  timeZone = DEFAULT_TIMEZONE
): string {
  const d = parseValidDate(date)
  if (!d) return '-'
  const { hour, minute } = getDateTimeParts(d, timeZone)
  return `${hour}.${minute} ${getTimezoneSuffix(timeZone)}`
}

/**
 * Ambil singkatan nama hari dalam bahasa Indonesia (Sen, Sel, Rab, Kam, Jum, Sab, Min)
 */
export function formatWeekdayShort(
  date: string | Date | null | undefined,
  timeZone = DEFAULT_TIMEZONE
): string {
  const d = parseValidDate(date)
  if (!d) return ''
  return new Intl.DateTimeFormat('id-ID', { weekday: 'short', timeZone }).format(d)
}

/**
 * Ambil singkatan nama bulan dalam bahasa Indonesia (Jan, Feb, Mar, Apr, Mei, Jun, Jul, Agu, Sep, Okt, Nov, Des)
 */
export function formatMonthShort(
  date: string | Date | null | undefined,
  timeZone = DEFAULT_TIMEZONE
): string {
  const d = parseValidDate(date)
  if (!d) return ''
  return new Intl.DateTimeFormat('id-ID', { month: 'short', timeZone }).format(d)
}

/**
 * Ambil inisial 1-2 huruf dari nama untuk AvatarFallback
 */
export function getInitials(name?: string | null): string {
  if (!name?.trim()) return 'S'
  const parts = name.trim().split(/\s+/)
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
  }
  return parts[0].slice(0, 2).toUpperCase()
}

const TABLE_ENUM_LABELS: Record<string, string> = {
  TOPUP_TUNAI: 'Top-up Tunai',
  TOPUP_ONLINE: 'Top-up Online',
  TOPUP_VA: 'Top-up VA',
  TOPUP: 'Top-up',
  BELANJA: 'Belanja',
  PENJUALAN: 'Penjualan',
  PENJUALAN_VOID: 'Refund Penjualan',
  KOREKSI: 'Koreksi',
  SALAH_INPUT_TOPUP: 'Salah Topup TU',
  PEMBALIK_TRANSAKSI_KASIR: 'Pembalik Kasir Sesi Tutup',
  PENYESUAIAN_AUDIT: 'Penyesuaian Audit',
  PENYESUAIAN_SALDO: 'Penyesuaian Saldo',
  TRANSFER: 'Transfer',
  REFUND: 'Refund',
  VOID: 'Refund',
  TRANSAKSI: 'Transaksi',
  SUKSES: 'Sukses',
  BERHASIL: 'Berhasil',
  PENDING: 'Menunggu',
  MENUNGGU: 'Menunggu',
  GAGAL: 'Gagal',
  BATAL: 'Batal',
  DIBATALKAN: 'Dibatalkan',
  SELESAI: 'Selesai',
  BELUM_SETOR: 'Belum Setor',
  SUDAH_SETOR: 'Sudah Setor',
  MENUNGGU_KONFIRMASI: 'Menunggu Konfirmasi',
  TERKONFIRMASI: 'Terkonfirmasi',
  SELISIH: 'Selisih',
  BARANG_MASUK: 'Barang Masuk',
  BARANG_KELUAR: 'Barang Keluar',
  BARANG_RUSAK: 'Barang Rusak',
  OPNAME_MASUK: 'Opname Masuk',
  OPNAME_KELUAR: 'Opname Keluar',
  STOK_AWAL: 'Stok Awal',
  TUNAI: 'Tunai',
  NON_TUNAI: 'Non Tunai',
  TRANSFER_BANK: 'Transfer Bank',
  SALDO_SISWA: 'Saldo Siswa',
  DEBIT: 'Debit',
  KREDIT: 'Kredit',
  MASUK: 'Masuk',
  KELUAR: 'Keluar',
  AKTIF: 'Aktif',
  NONAKTIF: 'Nonaktif',
  BLOCKED: 'Diblokir',
  TERBUKA: 'Terbuka',
  TERTUTUP: 'Tertutup',
}

/**
 * Format kode enum / status mentah dari database (mis. TOPUP_TUNAI, BELUM_SETOR)
 * menjadi label ramah pengguna tanpa karakter `_` atau `-` mentah.
 */
export function formatTableEnumLabel(
  value?: string | null,
  fallback = '-'
): string {
  if (!value) return fallback
  const trimmed = value.trim()
  if (!trimmed) return fallback

  const normalizedKey = trimmed.toUpperCase().replace(/[\s-]+/g, '_')
  if (TABLE_ENUM_LABELS[normalizedKey]) {
    return TABLE_ENUM_LABELS[normalizedKey]
  }

  // Fallback: ganti separator _ / - menjadi spasi lalu Title Case per kata
  const cleaned = trimmed.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim()
  if (!cleaned) return fallback

  return cleaned
    .toLowerCase()
    .split(' ')
    .map((word) => (word ? word.charAt(0).toUpperCase() + word.slice(1) : ''))
    .join(' ')
}
