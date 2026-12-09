/**
 * Akses tunggal ke data pengguna terautentikasi yang disimpan di storage browser
 * (kunci `kantin_user`). Seluruh store dan helper (auth-store, use-role-store,
 * use-idle-dialog-store, saldo-storage, api-client) wajib membaca/menulis lewat
 * modul ini agar parsing, normalisasi peran, dan nama kunci tidak terduplikasi.
 */
import type { AuthUser } from '@/stores/auth-store'
import { resolveUserRoleSafe } from '@/lib/role-utils'

export const AUTH_USER_STORAGE = 'kantin_user'

/** Bentuk longgar data pengguna dari storage (belum tentu lolos normalisasi peran). */
type StoredAuthUserRaw = Partial<AuthUser> & {
  name?: string
  sekolah_id?: number
}

function getStorage(kind: 'local' | 'session'): Storage | null {
  if (typeof window === 'undefined') return null
  try {
    const storage =
      kind === 'local' ? window.localStorage : window.sessionStorage
    return storage ?? null
  } catch {
    return null
  }
}

function parseRaw(storage: Storage | null): StoredAuthUserRaw | null {
  if (!storage) return null
  try {
    const raw = storage.getItem(AUTH_USER_STORAGE)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    return parsed && typeof parsed === 'object'
      ? (parsed as StoredAuthUserRaw)
      : null
  } catch {
    return null
  }
}

/**
 * Membaca data pengguna mentah tanpa normalisasi peran.
 * Dengan `includeSession`, sessionStorage diprioritaskan sebelum localStorage.
 */
export function readStoredAuthUserRaw(options?: {
  includeSession?: boolean
}): StoredAuthUserRaw | null {
  if (options?.includeSession) {
    const fromSession = parseRaw(getStorage('session'))
    if (fromSession) return fromSession
  }
  return parseRaw(getStorage('local'))
}

/**
 * Memastikan peran aktif pengguna valid terhadap daftar `roles` dari backend.
 * Mengembalikan null bila tidak ada peran valid (fail-closed).
 */
export function normalizeStoredUserRole(user: AuthUser): AuthUser | null {
  const effectiveRole = resolveUserRoleSafe(user.roles, user.currentRole)
  if (!effectiveRole) return null
  if (effectiveRole === user.currentRole) return user
  return { ...user, currentRole: effectiveRole }
}

/** Membaca pengguna dari localStorage dengan peran yang sudah dinormalisasi. */
export function readStoredAuthUser(): AuthUser | null {
  const raw = parseRaw(getStorage('local'))
  if (!raw) return null
  return normalizeStoredUserRole(raw as AuthUser)
}

export function writeStoredAuthUser(user: AuthUser): void {
  getStorage('local')?.setItem(AUTH_USER_STORAGE, JSON.stringify(user))
}

export function clearStoredAuthUser(): void {
  getStorage('local')?.removeItem(AUTH_USER_STORAGE)
  getStorage('session')?.removeItem(AUTH_USER_STORAGE)
}
