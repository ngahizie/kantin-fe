import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  getRoleLabel,
  resetRoleMismatchWarning,
  resolveRoleFromPeran,
  resolveUserRole,
  resolveUserRoleSafe,
} from './role-utils'

describe('role-utils (Issue #237)', () => {
  beforeEach(() => {
    resetRoleMismatchWarning()
  })

  it('memetakan seluruh varian peran ROLE_* backend termasuk varian seed/dev', () => {
    expect(resolveUserRole(['ROLE_ADMIN'])).toBe('admin')
    expect(resolveUserRole(['ROLE_ADMIN_SEKOLAH'])).toBe('admin')
    expect(resolveUserRole(['ROLE_PENGELOLA_KANTIN'])).toBe('pengelola')
    expect(resolveUserRole(['ROLE_PENGELOLA'])).toBe('pengelola')
    expect(resolveUserRole(['ROLE_PETUGAS_KANTIN'])).toBe('kasir')
    expect(resolveUserRole(['ROLE_PETUGAS'])).toBe('kasir')
    expect(resolveUserRole(['ROLE_TU_SEKOLAH'])).toBe('tu')
    expect(resolveUserRole(['ROLE_TATA_USAHA'])).toBe('tu')
    expect(resolveUserRole(['ROLE_BENDAHARA'])).toBe('bendahara')
    expect(resolveUserRole(['ROLE_KEPSEK'])).toBe('kepsek')
  })

  it('memprioritaskan roles[] backend di atas currentRole ketika terjadi konflik (kepsek vs admin shim)', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

    // Konflik pertama: roles=['ROLE_KEPSEK'] menang atas currentRole='admin' + console.warn 1x
    expect(resolveUserRole(['ROLE_KEPSEK'], 'admin')).toBe('kepsek')
    // Konflik kedua pada sesi sama: tetap menang roles[] tanpa mengulang console.warn
    expect(resolveUserRole(['ROLE_KEPSEK'], 'admin')).toBe('kepsek')

    expect(warnSpy).toHaveBeenCalledTimes(1)

    // Setelah sesi direset (logout), peringatan dapat muncul kembali pada sesi berikutnya
    resetRoleMismatchWarning()
    expect(resolveUserRole(['ROLE_KEPSEK'], 'admin')).toBe('kepsek')
    expect(warnSpy).toHaveBeenCalledTimes(2)

    warnSpy.mockRestore()
  })

  it('hanya menggunakan fallback currentRole ketika roles[] kosong', () => {
    expect(resolveUserRole([], 'kepsek')).toBe('kepsek')
    expect(resolveUserRole(undefined, 'kasir')).toBe('kasir')
  })

  it('fail-closed ketika roles[] berisi peran tak dikenal meski currentRole ada', () => {
    expect(() => resolveUserRole(['ROLE_HACKER'], 'admin')).toThrow(
      'Akun Anda tidak memiliki peran operasional yang valid.'
    )
    expect(resolveUserRoleSafe(['ROLE_HACKER'], 'admin')).toBeNull()
  })

  it('memetakan AktorKantin /api/auth/me ke UserRole dengan aman', () => {
    expect(resolveRoleFromPeran('KEPSEK')).toBe('kepsek')
    expect(resolveRoleFromPeran('ADMIN_SEKOLAH')).toBe('admin')
    expect(resolveRoleFromPeran('TU_SEKOLAH')).toBe('tu')
    expect(resolveRoleFromPeran('TATA_USAHA')).toBe('tu')
    expect(resolveRoleFromPeran('PENGELOLA_KANTIN')).toBe('pengelola')
    expect(resolveRoleFromPeran('PETUGAS_KANTIN')).toBe('kasir')
    expect(resolveRoleFromPeran('TIDAK_SAH')).toBeNull()
    expect(resolveRoleFromPeran(null)).toBeNull()
  })

  it('menghasilkan label peran yang benar untuk peran seed ROLE_ADMIN_SEKOLAH & ROLE_KEPSEK', () => {
    expect(getRoleLabel(undefined, ['ROLE_KEPSEK'])).toBe('Kepala Sekolah')
    expect(getRoleLabel(undefined, ['ROLE_ADMIN_SEKOLAH'])).toBe('Admin Sekolah')
    expect(getRoleLabel(undefined, ['ROLE_TATA_USAHA'])).toBe('Petugas TU')
    expect(getRoleLabel(null, undefined, undefined)).toBe('Staf Kantin')
  })
})
