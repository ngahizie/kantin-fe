import { useAuthStore } from '@/stores/auth-store'
import { SCHOOL_LOGO_BASE64, getSchoolLogoBase64 } from '@/assets/schoolLogoBase64'

export { SCHOOL_LOGO_BASE64 } from '@/assets/schoolLogoBase64'

interface SchoolProfile {
  name: string
  address: string
  logoBase64: string
}

/**
 * Mengambil informasi sekolah aktif dari auth store dengan fallback yang aman
 */
export function getSchoolProfile(): SchoolProfile {
  try {
    const user = useAuthStore.getState().auth.user
    const sekolahId = user?.sekolahId
    const name = user?.sekolahNama || 'Kantin SKOOLIA'
    const address = ''
    const logoBase64 = getSchoolLogoBase64(sekolahId, name)
    return { name, address, logoBase64 }
  } catch {
    return {
      name: 'Kantin SKOOLIA',
      address: '',
      logoBase64: SCHOOL_LOGO_BASE64,
    }
  }
}

/**
 * Menghapus embel-embel "Kantin Skoolia" dari judul, subjudul, atau catatan
 */
export function stripKantinSkoolia(text?: string | null): string {
  if (!text) return ''
  return text
    .replace(/\s*[-–—:]?\s*kantin\s+skoolia\b/gi, '')
    .replace(/\bkantin\s+skoolia\s*[-–—:]?\s*/gi, '')
    .replace(/^[-–—:\s]+|[-–—:\s]+$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

/**
 * Helper pencegahan Formula Injection (CWE-1236).
 * Menambahkan prefix petik tunggal (') bila nilai string diawali karakter formula (=, +, -, @, \t, \r).
 */
export function sanitizeFormulaCell(text: string | null | undefined): string {
  if (text === null || text === undefined) return '-'
  const str = String(text)
  if (!str.trim()) return '-'
  if (/^[=+@\-\t\r]/.test(str)) {
    return `'${str}`
  }
  const trimmed = str.trim()
  if (/^[=+@\-\t\r]/.test(trimmed)) {
    return `'${trimmed}`
  }
  return trimmed
}
