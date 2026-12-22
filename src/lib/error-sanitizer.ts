/**
 * Pola indikasi stack trace, error database, atau exception internal backend
 * yang tidak boleh ditampilkan ke pengguna (OWASP A02:2025 / NIST PR.DS-05).
 */
const SENSITIVE_ERROR_PATTERNS: RegExp[] = [
  /psql/i,
  /sqlstate/i,
  /syntax error/i,
  /foreign\s*key/i,
  /unique\s*constraint/i,
  /duplicate\s*key/i,
  /hibernate/i,
  /exception/i,
  /stack\s*trace/i,
  /connection\s+refused/i,
  /internal\s+server\s+error/i,
  /org\.spring/i,
  /java\./i,
  /at\s+com\./i,
]

/**
 * Membersihkan pesan error mentah dari detail internal dan tag PRD/BE,
 * serta membatasi panjang maksimum 150 karakter.
 * Mengembalikan string kosong jika pesan kosong atau terindikasi sensitif.
 */
export function sanitizeBusinessMessage(rawMessage: unknown): string {
  if (!rawMessage || typeof rawMessage !== 'string') {
    return ''
  }

  const trimmed = rawMessage.trim()
  if (!trimmed) return ''

  for (const pattern of SENSITIVE_ERROR_PATTERNS) {
    if (pattern.test(trimmed)) {
      return ''
    }
  }

  const cleaned = trimmed
    .replace(/\s*\((?:PRD|BE)[^)]*\)/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim()

  if (!cleaned) return ''
  if (cleaned.length > 150) {
    return cleaned.slice(0, 147) + '...'
  }

  return cleaned
}

/**
 * Sanitasi pesan error mentah dengan fallback aman bila kosong atau mengandung detail internal.
 */
export function sanitizeErrorMessage(
  rawMessage: string,
  fallback: string
): string {
  return sanitizeBusinessMessage(rawMessage) || fallback
}
