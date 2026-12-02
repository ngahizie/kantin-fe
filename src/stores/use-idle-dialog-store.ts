import { create } from 'zustand'
import { ROLE_LABELS, type UserRole } from '@/lib/role-utils'
import * as roleStoreModule from '@/stores/use-role-store'

function getRoleLabel(role: UserRole): string {
  return (
    roleStoreModule.ROLE_CONFIGS?.[role]?.label ??
    ROLE_LABELS[role] ??
    ROLE_LABELS.admin
  )
}

interface IdleDialogState {
  open: boolean
  holderName: string
  roleLabel: string
  remainingSeconds: number | null
  openDialog: (holderName: string, roleLabel: string) => void
  closeDialog: () => void
  setRemainingSeconds: (seconds: number | null) => void
}

export const useIdleDialogStore = create<IdleDialogState>((set) => ({
  open: false,
  holderName: 'Pengguna',
  roleLabel: getRoleLabel('admin'),
  remainingSeconds: null,
  openDialog: (holderName, roleLabel) =>
    set((state) => {
      if (state.open) return state
      return {
        open: true,
        holderName: holderName.trim() || 'Pengguna',
        roleLabel: roleLabel.trim() || getRoleLabel('admin'),
      }
    }),
  closeDialog: () =>
    set({
      open: false,
      holderName: 'Pengguna',
      roleLabel: getRoleLabel('admin'),
    }),
  setRemainingSeconds: (seconds) =>
    set((state) =>
      state.remainingSeconds === seconds ? state : { remainingSeconds: seconds }
    ),
}))

interface StoredIdleUser {
  nama?: string
  name?: string
  username?: string
  currentRole?: string
}

/**
 * Ambil nama pemegang perangkat dan label peran saat ini sebelum auth di-reset.
 */
export function captureSessionHolder(override?: {
  name?: string | null
  role?: string | null
}): { holderName: string; roleLabel: string } {
  const roleState = roleStoreModule.useRoleStore.getState()
  let storedUser: StoredIdleUser | null = null

  if (typeof window !== 'undefined') {
    try {
      const raw =
        sessionStorage.getItem('kantin_user') ||
        localStorage.getItem('kantin_user')
      storedUser = raw ? (JSON.parse(raw) as StoredIdleUser) : null
    } catch {
      storedUser = null
    }
  }

  const roleKey = (override?.role ||
    roleState.currentRole ||
    storedUser?.currentRole ||
    'admin') as UserRole
  const roleLabel = getRoleLabel(roleKey)
  const holderName = (
    override?.name ||
    roleState.userName ||
    storedUser?.nama ||
    storedUser?.name ||
    storedUser?.username ||
    'Pengguna'
  ).trim()

  return { holderName, roleLabel }
}
