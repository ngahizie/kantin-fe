export const DEFAULT_SCHOOL_LOGO_PATH = '/logo.png'

const SCHOOL_LOGO_PATHS: Record<number, string> = {
  1: '/logo-sekolah-1.png',
  10: '/logo-sekolah-10.png',
}

/**
 * Mengambil path aset logo sekolah berdasarkan sekolahId dengan fallback ke logo default.
 */
export function getSchoolLogoPath(sekolahId?: number | null): string {
  if (typeof sekolahId === 'number' && sekolahId in SCHOOL_LOGO_PATHS) {
    return SCHOOL_LOGO_PATHS[sekolahId]
  }
  return DEFAULT_SCHOOL_LOGO_PATH
}
