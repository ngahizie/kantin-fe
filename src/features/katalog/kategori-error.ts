import { sanitizeErrorMessage } from '@/lib/error-sanitizer'

/**
 * Sanitasi pesan error kategori agar aman dari verbose error disclosure (OWASP A02:2025 / NIST PR.DS-05)
 * dan membatasi panjang teks agar visual antarmuka pengguna tidak rusak.
 */
export function sanitizeKategoriErrorMessage(
  rawMessage: string,
  fallback = 'Terjadi kesalahan saat memproses data kategori'
): string {
  return sanitizeErrorMessage(rawMessage, fallback)
}
