import { create } from 'zustand'
import { getCookie, setCookie, removeCookie } from '@/lib/cookies'
import { useRoleStore, type UserRole } from '@/stores/use-role-store'
import { useCartStore } from '@/stores/use-cart-store'
import apiClient from '@/lib/api-client'
import {
  clearSharedIdleActivityAt,
  DEFAULT_IDLE_TIMEOUT_SECONDS,
} from '@/lib/idle-timeout'
import { PENDING_TAP_SESSION_KEY } from '@/features/kasir/pending-tap-session'
import {
  resetRoleMismatchWarning,
  resolveRoleFromPeran,
  resolveUserRoleSafe,
} from '@/lib/role-utils'

const ACCESS_TOKEN_COOKIE = 'kantin_access_token'
const ACCESS_TOKEN_STORAGE = 'kantin_token'
const AUTH_USER_STORAGE = 'kantin_user'

export interface AuthUser {
  userId: string | number
  nama: string
  email: string
  username?: string
  sekolahId: number
  sekolahNama: string
  roles: string[]
  currentRole: UserRole
  allowedReports?: string[]
  exp?: number
}

interface AuthMePayload {
  userId?: string | number
  nama?: string
  peran?: string
  sekolahId?: number
  idleTimeoutSeconds?: number
  laporanDiizinkan?: unknown
}

interface AuthState {
  auth: {
    user: AuthUser | null
    accessToken: string
    /** Batas idle auto-logout dari backend (detik). */
    idleTimeoutSeconds: number
    setUser: (user: AuthUser | null) => void
    setAccessToken: (accessToken: string) => void
    resetAccessToken: () => void
    reset: () => void
    signOut: () => Promise<void>
    verifySession: (options?: { skipIdleActivity?: boolean }) => Promise<boolean>
    isAuthenticated: () => boolean
    hasRole: (allowedRoles: UserRole[], requiredReports?: string[]) => boolean
  }
}

function normalizeUserRole(user: AuthUser): AuthUser | null {
  const effectiveRole = resolveUserRoleSafe(user.roles, user.currentRole)
  if (!effectiveRole) return null
  if (effectiveRole === user.currentRole) return user
  return { ...user, currentRole: effectiveRole }
}

function reconcilePeranWithUser(
  peran: string | undefined,
  existingUser: AuthUser | null
): UserRole | null {
  const mapped = resolveRoleFromPeran(peran)
  if (!mapped) return null

  // Catatan KlaimResolver BE: BENDAHARA dan TATA_USAHA sama-sama bermuara ke AktorKantin.TU_SEKOLAH.
  // Jangan turunkan peran 'bendahara' menjadi 'tu' saat /api/auth/me mengembalikan peran='TU_SEKOLAH'.
  const hasBendaharaRole =
    existingUser?.currentRole === 'bendahara' ||
    Boolean(
      existingUser?.roles?.some(
        (r) => r.trim().toUpperCase() === 'ROLE_BENDAHARA'
      )
    )
  if (mapped === 'tu' && hasBendaharaRole) {
    return 'bendahara'
  }

  return mapped
}

function parseStoredUser(): AuthUser | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = localStorage.getItem(AUTH_USER_STORAGE)
    if (!raw) return null
    const parsed = JSON.parse(raw) as AuthUser
    return normalizeUserRole(parsed)
  } catch {
    return null
  }
}

function parseStoredToken(): string {
  if (typeof window === 'undefined') return ''
  const cookieVal = getCookie(ACCESS_TOKEN_COOKIE)
  if (cookieVal) {
    try {
      return JSON.parse(cookieVal)
    } catch {
      return cookieVal
    }
  }
  return localStorage.getItem(ACCESS_TOKEN_STORAGE) || ''
}

function syncRoleStoreFromUser(user: AuthUser | null) {
  const roleStore = useRoleStore.getState()
  if (user) {
    roleStore.setRole(user.currentRole)
    roleStore.setAllowedReports(
      Array.isArray(user.allowedReports) ? user.allowedReports : null
    )
    roleStore.setSchoolName(user.sekolahNama)
    roleStore.setUserName(user.nama)
    roleStore.setUserEmail(user.username || user.email)
  } else {
    roleStore.setRole(null)
    roleStore.setAllowedReports(null)
    roleStore.setSchoolName('')
    roleStore.setUserName('')
    roleStore.setUserEmail('')
  }
}

export const useAuthStore = create<AuthState>()((set, get) => {
  const initialToken = parseStoredToken()
  const initialUser = parseStoredUser()

  if (initialUser) {
    syncRoleStoreFromUser(initialUser)
  }

  return {
    auth: {
      user: initialUser,
      accessToken: initialToken,
      idleTimeoutSeconds: DEFAULT_IDLE_TIMEOUT_SECONDS,

      setUser: (user) => {
        const normalizedUser = user ? normalizeUserRole(user) : null
        if (normalizedUser) {
          localStorage.setItem(AUTH_USER_STORAGE, JSON.stringify(normalizedUser))
          syncRoleStoreFromUser(normalizedUser)
        } else {
          localStorage.removeItem(AUTH_USER_STORAGE)
          syncRoleStoreFromUser(null)
        }
        // Kosongkan keranjang agar tidak membawa item dari sesi sebelumnya (issue #143)
        useCartStore.getState().clearCart()
        set((state) => ({ ...state, auth: { ...state.auth, user: normalizedUser } }))
      },

      setAccessToken: (accessToken) => {
        if (accessToken) {
          setCookie(ACCESS_TOKEN_COOKIE, JSON.stringify(accessToken))
          localStorage.setItem(ACCESS_TOKEN_STORAGE, accessToken)
        } else {
          removeCookie(ACCESS_TOKEN_COOKIE)
          localStorage.removeItem(ACCESS_TOKEN_STORAGE)
        }
        set((state) => ({ ...state, auth: { ...state.auth, accessToken } }))
      },

      resetAccessToken: () => {
        removeCookie(ACCESS_TOKEN_COOKIE)
        localStorage.removeItem(ACCESS_TOKEN_STORAGE)
        set((state) => ({ ...state, auth: { ...state.auth, accessToken: '' } }))
      },

      reset: () => {
        removeCookie(ACCESS_TOKEN_COOKIE)
        localStorage.removeItem(ACCESS_TOKEN_STORAGE)
        localStorage.removeItem(AUTH_USER_STORAGE)
        clearSharedIdleActivityAt()
        if (typeof sessionStorage !== 'undefined') {
          sessionStorage.removeItem(ACCESS_TOKEN_STORAGE)
          sessionStorage.removeItem(AUTH_USER_STORAGE)
          sessionStorage.removeItem(PENDING_TAP_SESSION_KEY)
        }
        resetRoleMismatchWarning()
        syncRoleStoreFromUser(null)
        // Kosongkan keranjang saat pengguna keluar / reset auth (issue #143)
        useCartStore.getState().clearCart()
        set((state) => ({
          ...state,
          auth: { ...state.auth, user: null, accessToken: '' },
        }))
      },

      signOut: async () => {
        const token = get().auth.accessToken || parseStoredToken()
        if (token) {
          try {
            await apiClient.post(
              '/api/auth/cabut',
              null,
              {
                timeout: 4000,
                silent: true,
                skipToast: true,
              }
            )
          } catch (error) {
            // eslint-disable-next-line no-console
            console.warn('[Auth] Gagal mencabut token di server (kemungkinan offline/network error):', error)
          }
        }
        get().auth.reset()
      },

      verifySession: async (options?: { skipIdleActivity?: boolean }) => {
        const token = get().auth.accessToken || parseStoredToken()
        if (!token || !get().auth.isAuthenticated()) {
          get().auth.reset()
          return false
        }

        try {
          const res = await apiClient.get('/api/auth/me', {
            timeout: 5000,
            silent: true,
            skipToast: true,
            ...(options?.skipIdleActivity ? { skipIdleActivity: true } : {}),
          })

          if (res.status === 200) {
            const konteks = (res.data as { data?: AuthMePayload })?.data
            const detik = Number(konteks?.idleTimeoutSeconds)
            const currentUser = get().auth.user || parseStoredUser()
            const reconciledRole = reconcilePeranWithUser(
              konteks?.peran,
              currentUser
            )
            const allowedReports = Array.isArray(konteks?.laporanDiizinkan)
              ? konteks.laporanDiizinkan.filter(
                  (item): item is string => typeof item === 'string'
                )
              : undefined

            if (reconciledRole) {
              useRoleStore.getState().setRole(reconciledRole)
            }
            if (allowedReports !== undefined) {
              useRoleStore.getState().setAllowedReports(allowedReports)
            }

            let nextUser = currentUser
            if (currentUser && (reconciledRole || allowedReports !== undefined)) {
              const updatedRole = reconciledRole ?? currentUser.currentRole
              const roleChanged = updatedRole !== currentUser.currentRole
              const reportsChanged =
                allowedReports !== undefined &&
                JSON.stringify(currentUser.allowedReports) !==
                  JSON.stringify(allowedReports)

              if (roleChanged || reportsChanged) {
                nextUser = {
                  ...currentUser,
                  currentRole: updatedRole,
                  ...(allowedReports !== undefined ? { allowedReports } : {}),
                }
                localStorage.setItem(AUTH_USER_STORAGE, JSON.stringify(nextUser))
              }
            } else if (!currentUser && reconciledRole && konteks?.userId) {
              nextUser = {
                userId: konteks.userId,
                nama: konteks.nama || 'Staf Kantin',
                email: '',
                sekolahId: konteks.sekolahId ?? 1,
                sekolahNama: useRoleStore.getState().schoolName || 'PAUD SKOOLIA',
                roles: konteks.peran ? [`ROLE_${konteks.peran}`] : [],
                currentRole: reconciledRole,
                ...(allowedReports !== undefined ? { allowedReports } : {}),
              }
              localStorage.setItem(AUTH_USER_STORAGE, JSON.stringify(nextUser))
            }

            set((state) => ({
              ...state,
              auth: {
                ...state.auth,
                user: nextUser,
                idleTimeoutSeconds:
                  Number.isFinite(detik) && detik > 0
                    ? detik
                    : state.auth.idleTimeoutSeconds,
              },
            }))

            return true
          }
          return false
        } catch (error: unknown) {
          const axiosErr = error as { response?: { status?: number } }
          if (axiosErr?.response?.status === 401) {
            get().auth.reset()
            return false
          }
          // Jika gagal karena offline/koneksi terputus dan tidak ada response dari server,
          // biarkan pengguna tetap masuk jika token lokal masih sah (mendukung mode kasir offline)
          if (!axiosErr?.response) {
            // eslint-disable-next-line no-console
            console.warn('[Auth] Gagal memverifikasi sesi ke server (jaringan/offline), gunakan status lokal:', error)
            return get().auth.isAuthenticated()
          }
          return false
        }
      },

      isAuthenticated: () => {
        const token = get().auth.accessToken || parseStoredToken()
        if (!token || !token.trim()) return false
        try {
          const parts = token.split('.')
          if (parts.length === 3) {
            // Cek masa berlaku JWT (exp claim)
            const payload = JSON.parse(atob(parts[1]))
            if (payload.exp && payload.exp * 1000 < Date.now()) {
              return false // Token kedaluwarsa
            }
          }
          return true
        } catch {
          return true
        }
      },

      hasRole: (allowedRoles: UserRole[], requiredReports?: string[]) => {
        const user = get().auth.user || parseStoredUser()
        const activeRole =
          (user ? resolveUserRoleSafe(user.roles, user.currentRole) : null) ??
          useRoleStore.getState().currentRole
        if (!activeRole) return false
        if (!allowedRoles.includes(activeRole)) return false

        if (requiredReports && requiredReports.length > 0) {
          const allowedReports = useRoleStore.getState().allowedReports
          if (Array.isArray(allowedReports)) {
            return requiredReports.some((kode) => allowedReports.includes(kode))
          }
        }
        return true
      },
    },
  }
})
