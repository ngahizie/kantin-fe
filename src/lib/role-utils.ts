export type UserRole =
  | 'admin'
  | 'pengelola'
  | 'tu'
  | 'bendahara'
  | 'kasir'
  | 'kepsek'

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Admin Sekolah',
  kepsek: 'Kepala Sekolah',
  pengelola: 'Pengelola Kantin',
  tu: 'Petugas TU',
  bendahara: 'Bendahara Sekolah',
  kasir: 'Petugas Kasir POS',
}

export const VALID_USER_ROLES: readonly UserRole[] = [
  'kasir',
  'pengelola',
  'tu',
  'bendahara',
  'kepsek',
  'admin',
]

const BACKEND_ROLE_MAPPINGS: ReadonlyArray<{
  backendRole: string
  role: UserRole
}> = [
  { backendRole: 'ROLE_KEPSEK', role: 'kepsek' },
  { backendRole: 'ROLE_BENDAHARA', role: 'bendahara' },
  { backendRole: 'ROLE_TU_SEKOLAH', role: 'tu' },
  { backendRole: 'ROLE_TATA_USAHA', role: 'tu' },
  { backendRole: 'ROLE_PETUGAS_KANTIN', role: 'kasir' },
  { backendRole: 'ROLE_PETUGAS', role: 'kasir' },
  { backendRole: 'ROLE_PENGELOLA_KANTIN', role: 'pengelola' },
  { backendRole: 'ROLE_PENGELOLA', role: 'pengelola' },
  { backendRole: 'ROLE_ADMIN_SEKOLAH', role: 'admin' },
  { backendRole: 'ROLE_ADMIN', role: 'admin' },
]

const LABEL_MATCH_ORDER: ReadonlyArray<{
  backendRoles: readonly string[]
  role: UserRole
  usernameHint?: string
}> = [
  { backendRoles: ['ROLE_KEPSEK'], role: 'kepsek', usernameHint: 'kepsek' },
  { backendRoles: ['ROLE_BENDAHARA'], role: 'bendahara', usernameHint: 'bendahara' },
  {
    backendRoles: ['ROLE_TU_SEKOLAH', 'ROLE_TATA_USAHA'],
    role: 'tu',
    usernameHint: 'tu',
  },
  {
    backendRoles: ['ROLE_PETUGAS_KANTIN', 'ROLE_PETUGAS'],
    role: 'kasir',
    usernameHint: 'kasir',
  },
  {
    backendRoles: ['ROLE_PENGELOLA_KANTIN', 'ROLE_PENGELOLA'],
    role: 'pengelola',
    usernameHint: 'pengelola',
  },
  {
    backendRoles: ['ROLE_ADMIN_SEKOLAH', 'ROLE_ADMIN'],
    role: 'admin',
  },
]

let hasWarnedRoleConflict = false

/**
 * Mengatur ulang status peringatan konflik peran saat sesi berubah / logout.
 */
export function resetRoleMismatchWarning(): void {
  hasWarnedRoleConflict = false
}

function normalizeRoleString(raw?: string | null): string {
  return (raw || '').trim().toUpperCase().replace(/-/g, '_').replace(/\s+/g, '_')
}

function matchBackendRoleList(roles: readonly string[]): UserRole | null {
  const normalized = roles
    .map((r) => {
      const n = normalizeRoleString(r)
      if (!n) return ''
      return n.startsWith('ROLE_') ? n : `ROLE_${n}`
    })
    .filter(Boolean)
  const matched = BACKEND_ROLE_MAPPINGS.find(
    ({ backendRole, role }) =>
      normalized.includes(backendRole) ||
      normalized.includes(`ROLE_${role.toUpperCase()}`)
  )
  return matched ? matched.role : null
}

/**
 * Memeriksa apakah string peran termasuk `UserRole` yang valid.
 */
export function isValidUserRole(role: unknown): role is UserRole {
  return typeof role === 'string' && VALID_USER_ROLES.includes(role as UserRole)
}

/**
 * Memetakan array peran backend (`ROLE_*`) atau fallback `currentRole` menjadi `UserRole`.
 * Aturan otoritatif (Issue #237):
 * 1. `roles[]` backend diprioritaskan penuh di atas `currentRole` (termasuk shim dev).
 * 2. Jika keduanya bertentangan, gunakan hasil `roles[]` + `console.warn` maksimal 1x per sesi.
 * 3. `currentRole` hanya dipakai bila `roles[]` kosong.
 * 4. Jika `roles[]` berisi nilai yang tidak dikenal atau tidak ada peran valid -> lempar error (fail-closed).
 */
export function resolveUserRole(roles?: string[], currentRole?: string): UserRole {
  const normalizedCurrent =
    typeof currentRole === 'string' ? currentRole.trim() : undefined

  if (roles && roles.length > 0) {
    const resolvedFromBackend = matchBackendRoleList(roles)
    if (resolvedFromBackend) {
      if (
        normalizedCurrent &&
        isValidUserRole(normalizedCurrent) &&
        normalizedCurrent !== resolvedFromBackend &&
        !hasWarnedRoleConflict
      ) {
        hasWarnedRoleConflict = true
        // eslint-disable-next-line no-console
        console.warn(
          `[RBAC] Konflik peran: currentRole="${normalizedCurrent}" bertentangan dengan roles=${JSON.stringify(roles)}. Memakai "${resolvedFromBackend}" dari roles[] backend.`
        )
      }
      return resolvedFromBackend
    }
    throw new Error('Akun Anda tidak memiliki peran operasional yang valid.')
  }

  if (normalizedCurrent && isValidUserRole(normalizedCurrent)) {
    return normalizedCurrent
  }

  throw new Error('Akun Anda tidak memiliki peran operasional yang valid.')
}

/**
 * Versi aman tanpa throw untuk menghidrasi cache lokal / state awal sebelum terverifikasi.
 */
export function resolveUserRoleSafe(
  roles?: string[],
  currentRole?: string | null
): UserRole | null {
  try {
    return resolveUserRole(roles, currentRole ?? undefined)
  } catch {
    return null
  }
}

/**
 * Memetakan field `peran` (`AktorKantin` dari `GET /api/auth/me`) menjadi `UserRole`.
 * Mengembalikan `null` jika peran tidak dikenali (fail-closed).
 */
export function resolveRoleFromPeran(peran?: string | null): UserRole | null {
  const norm = normalizeRoleString(peran)
  if (!norm) return null

  const withPrefix = norm.startsWith('ROLE_') ? norm : `ROLE_${norm}`
  return matchBackendRoleList([withPrefix])
}

/**
 * Menghasilkan label peran yang ramah pengguna dari role aktif, daftar peran backend, atau username.
 */
export function getRoleLabel(
  role?: string | null,
  roles?: string[],
  usernameOrEmail?: string
): string {
  const normUser = (usernameOrEmail || '').toLowerCase()
  const normRoles = (roles || []).map((r) => normalizeRoleString(r))

  const matched = LABEL_MATCH_ORDER.find(
    ({ backendRoles, role: candidate, usernameHint }) =>
      backendRoles.some((br) => normRoles.includes(br)) ||
      role === candidate ||
      Boolean(usernameHint && normUser.includes(usernameHint))
  )
  if (matched) {
    return ROLE_LABELS[matched.role]
  }
  return role && role in ROLE_LABELS
    ? ROLE_LABELS[role as UserRole]
    : 'Staf Kantin'
}
