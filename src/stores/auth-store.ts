import { create } from 'zustand'
import { getCookie, setCookie, removeCookie } from '@/lib/cookies'
import { useRoleStore, type UserRole } from '@/stores/use-role-store'
import { useCartStore } from '@/stores/use-cart-store'
import apiClient from '@/lib/api-client'
import { DEFAULT_IDLE_TIMEOUT_SECONDS } from '@/lib/idle-timeout'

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
  exp?: number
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
    verifySession: () => Promise<boolean>
    isAuthenticated: () => boolean
    hasRole: (allowedRoles: UserRole[]) => boolean
  }
}

function parseStoredUser(): AuthUser | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = localStorage.getItem(AUTH_USER_STORAGE)
    return raw ? JSON.parse(raw) : null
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

export const useAuthStore = create<AuthState>()((set, get) => {
  const initialToken = parseStoredToken()
  const initialUser = parseStoredUser()

  if (initialUser) {
    useRoleStore.getState().setRole(initialUser.currentRole)
    useRoleStore.getState().setSchoolName(initialUser.sekolahNama)
    useRoleStore.getState().setUserName(initialUser.nama)
    useRoleStore.getState().setUserEmail(initialUser.username || initialUser.email)
  }

  return {
    auth: {
      user: initialUser,
      accessToken: initialToken,
      idleTimeoutSeconds: DEFAULT_IDLE_TIMEOUT_SECONDS,

      setUser: (user) => {
        if (user) {
          localStorage.setItem(AUTH_USER_STORAGE, JSON.stringify(user))
          // Sinkronisasi ke useRoleStore untuk header, sidebar, dan profil
          useRoleStore.getState().setRole(user.currentRole)
          useRoleStore.getState().setSchoolName(user.sekolahNama)
          useRoleStore.getState().setUserName(user.nama)
          useRoleStore.getState().setUserEmail(user.username || user.email)
        } else {
          localStorage.removeItem(AUTH_USER_STORAGE)
          useRoleStore.getState().setUserName('')
          useRoleStore.getState().setUserEmail('')
        }
        // Kosongkan keranjang agar tidak membawa item dari sesi sebelumnya (issue #143)
        useCartStore.getState().clearCart()
        set((state) => ({ ...state, auth: { ...state.auth, user } }))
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
        if (typeof sessionStorage !== 'undefined') {
          sessionStorage.removeItem(ACCESS_TOKEN_STORAGE)
          sessionStorage.removeItem(AUTH_USER_STORAGE)
        }
        useRoleStore.getState().setRole('admin')
        useRoleStore.getState().setSchoolName('')
        useRoleStore.getState().setUserName('')
        useRoleStore.getState().setUserEmail('')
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

      verifySession: async () => {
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
          })

          if (res.status === 200) {
            const konteks = (res.data as { data?: { idleTimeoutSeconds?: number } })?.data
            const detik = Number(konteks?.idleTimeoutSeconds)
            if (Number.isFinite(detik) && detik > 0) {
              set((state) => ({
                ...state,
                auth: { ...state.auth, idleTimeoutSeconds: detik },
              }))
            }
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

      hasRole: (allowedRoles: UserRole[]) => {
        const user = get().auth.user || parseStoredUser()
        if (!user) return false
        return allowedRoles.includes(user.currentRole)
      },
    },
  }
})
