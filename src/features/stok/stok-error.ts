import { sanitizeErrorMessage } from '@/lib/error-sanitizer'

/**
 * Sanitasi pesan error mutasi & stok agar aman dari verbose error disclosure (OWASP A02:2025 / NIST PR.DS-05)
 * dan membatasi panjang teks agar visual antarmuka pengguna tidak rusak.
 */
export function sanitizeStokErrorMessage(
  rawMessage: string,
  fallback = 'Terjadi kesalahan saat memproses data stok'
): string {
  return sanitizeErrorMessage(rawMessage, fallback)
}
