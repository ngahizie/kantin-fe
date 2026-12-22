import { sanitizeErrorMessage } from '@/lib/error-sanitizer'

/**
 * Sanitasi pesan error transaksi kasir agar aman dari verbose error disclosure (OWASP A02:2025 / NIST PR.DS-05)
 * dan membatasi panjang teks agar visual antarmuka pengguna tidak rusak.
 */
export function sanitizeKasirErrorMessage(
  rawMessage: string,
  fallback = 'Terjadi kesalahan saat memproses transaksi kasir'
): string {
  return sanitizeErrorMessage(rawMessage, fallback)
}
