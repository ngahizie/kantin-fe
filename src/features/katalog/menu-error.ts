import { sanitizeErrorMessage } from '@/lib/error-sanitizer'

/**
 * Sanitasi pesan error menu agar aman dari verbose error disclosure (OWASP A02:2025 / NIST PR.DS-05)
 * dan membatasi panjang teks agar visual antarmuka pengguna tidak rusak (OWASP A10 / NIST SI-10).
 */
export function sanitizeMenuErrorMessage(
  rawMessage: string,
  fallback = 'Terjadi kesalahan saat memproses data menu'
): string {
  return sanitizeErrorMessage(rawMessage, fallback)
}

/**
 * Ekstraksi pesan error dari Axios/Error object dengan sanitasi otomatis.
 */
export function extractMenuErrorMessage(err: unknown): string {
  if (typeof err === 'object' && err !== null && 'response' in err) {
    const axiosErr = err as {
      response?: {
        status?: number
        data?: { message?: string }
      }
    }
    const status = axiosErr.response?.status
    if (status === 404) {
      return 'Menu dengan nomor ini tidak ditemukan. Mungkin sudah dihapus atau tautannya salah.'
    }
    if (status === 403) {
      return 'Anda tidak memiliki hak akses untuk melihat menu ini.'
    }
    const serverMsg = axiosErr.response?.data?.message
    if (serverMsg && typeof serverMsg === 'string') {
      return sanitizeMenuErrorMessage(serverMsg)
    }
  }

  if (err instanceof Error && err.message) {
    if (err.message.includes('404')) {
      return 'Menu dengan nomor ini tidak ditemukan. Mungkin sudah dihapus atau tautannya salah.'
    }
    return sanitizeMenuErrorMessage(err.message)
  }

  return 'Menu tidak dapat dimuat. Terjadi kesalahan pada sistem.'
}

/**
 * Sanitasi param ID dari URL agar tidak menyebabkan UI overflow.
 */
export function sanitizeParamId(rawId: string, maxLength = 30): string {
  if (!rawId) return ''
  const trimmed = rawId.trim()
  if (trimmed.length > maxLength) {
    return trimmed.slice(0, maxLength) + '...'
  }
  return trimmed
}
