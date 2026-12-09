import { create } from 'zustand'
import {
  ROLE_LABELS,
  resolveUserRoleSafe,
  type UserRole,
} from '@/lib/role-utils'
import { readStoredAuthUserRaw } from '@/lib/auth-storage'

export type { UserRole }

interface RoleConfig {
  id: UserRole
  label: string
  description: string
  badgeColor: string
}

export const ROLE_CONFIGS: Record<UserRole, RoleConfig> = {
  admin: {
    id: 'admin',
    label: ROLE_LABELS.admin,
    description: 'Akses administrasi sistem, kontrol kartu siswa, dan pelaporan keuangan',
    badgeColor: 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-200 dark:border-red-800',
  },
  kepsek: {
    id: 'kepsek',
    label: ROLE_LABELS.kepsek,
    description: 'Akses pemantauan dan laporan eksekutif kantin sekolah',
    badgeColor: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-200 dark:border-indigo-800',
  },
  pengelola: {
    id: 'pengelola',
    label: ROLE_LABELS.pengelola,
    description: 'Manajemen katalog menu, restock, dan opname inventaris',
    badgeColor: 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-200 dark:border-blue-800',
  },
  tu: {
    id: 'tu',
    label: ROLE_LABELS.tu,
    description: 'Layanan isi saldo siswa & setoran kas TU harian',
    badgeColor: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800',
  },
  bendahara: {
    id: 'bendahara',
    label: ROLE_LABELS.bendahara,
    description: 'Cek selisih uang, mutasi koreksi, dan laporan keuangan',
    badgeColor: 'bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-200 dark:border-purple-800',
  },
  kasir: {
    id: 'kasir',
    label: ROLE_LABELS.kasir,
    description: 'Operasional layar kasir POS dan transaksi RFID harian',
    badgeColor: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-200 dark:border-amber-800',
  },
}

/**
 * Mengembalikan rute beranda (home) default untuk setiap role:
 * - kasir -> /kasir
 * - pengelola, tu, bendahara, kepsek, admin -> / (Dashboard)
 */
export function getRoleHomePath(role?: UserRole | string | null): string {
  if (role === 'kasir') {
    return '/kasir'
  }
  return '/'
}

interface RoleStoreState {
  /** `null` berarti peran belum diketahui / belum terhidrasi (fail-closed, tidak pernah default ke 'admin'). */
  currentRole: UserRole | null
  /** Daftar kode JenisLaporan yang diizinkan dari `GET /api/auth/me` (null bila BE belum menyediakannya). */
  allowedReports: string[] | null
  schoolName: string
  canteenName: string
  moduleStatus: 'ONLINE' | 'STANDALONE' | 'MAINTENANCE'
  userName: string
  userEmail: string
  setRole: (role: UserRole | null) => void
  setAllowedReports: (reports: string[] | null) => void
  setModuleStatus: (status: 'ONLINE' | 'STANDALONE' | 'MAINTENANCE') => void
  setSchoolName: (name: string) => void
  setUserName: (name: string) => void
  setUserEmail: (email: string) => void
}

/**
 * Store ini adalah cermin (mirror) dari `useAuthStore`: `auth-store` satu-satunya
 * penulis data pengguna, dan menyinkronkan peran/laporan/nama ke sini. State awal
 * dihidrasi lewat pembaca storage tunggal (`@/lib/auth-storage`) agar konsisten.
 */
const storedUser = readStoredAuthUserRaw()
const initialStoredRole = storedUser
  ? resolveUserRoleSafe(storedUser.roles, storedUser.currentRole)
  : null
const initialAllowedReports = Array.isArray(storedUser?.allowedReports)
  ? (storedUser.allowedReports as unknown[]).filter(
      (item): item is string => typeof item === 'string'
    )
  : null

export const useRoleStore = create<RoleStoreState>((set) => ({
  currentRole: initialStoredRole,
  allowedReports: initialAllowedReports,
  schoolName: storedUser?.sekolahNama || 'PAUD SKOOLIA',
  canteenName: 'Kantin SKOOLIA',
  moduleStatus: 'ONLINE',
  userName: storedUser?.nama || '',
  userEmail: storedUser?.username || storedUser?.email || '',
  setRole: (role) => set({ currentRole: role }),
  setAllowedReports: (reports) => set({ allowedReports: reports }),
  setModuleStatus: (status) => set({ moduleStatus: status }),
  setSchoolName: (name) => set({ schoolName: name }),
  setUserName: (name) => set({ userName: name }),
  setUserEmail: (email) => set({ userEmail: email }),
}))
