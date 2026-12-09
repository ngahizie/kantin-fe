import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { AuthUser } from '@/stores/auth-store'
import {
  AUTH_USER_STORAGE,
  clearStoredAuthUser,
  normalizeStoredUserRole,
  readStoredAuthUser,
  readStoredAuthUserRaw,
  writeStoredAuthUser,
} from './auth-storage'

const sampleUser: AuthUser = {
  userId: 7,
  nama: 'Siti Bendahara',
  email: 'siti@skoolia.test',
  sekolahId: 10,
  sekolahNama: 'SMA Skoolia',
  roles: ['ROLE_BENDAHARA'],
  currentRole: 'bendahara',
}

describe('auth-storage', () => {
  beforeEach(() => {
    window.localStorage.clear()
    window.sessionStorage.clear()
  })

  afterEach(() => {
    window.localStorage.clear()
    window.sessionStorage.clear()
  })

  it('menulis dan membaca pengguna lewat satu kunci kantin_user', () => {
    writeStoredAuthUser(sampleUser)

    expect(window.localStorage.getItem(AUTH_USER_STORAGE)).toBe(
      JSON.stringify(sampleUser)
    )
    expect(readStoredAuthUser()).toEqual(sampleUser)
  })

  it('mengembalikan null untuk data kosong, korup, atau bukan objek', () => {
    expect(readStoredAuthUser()).toBeNull()

    window.localStorage.setItem(AUTH_USER_STORAGE, '{ invalid_json')
    expect(readStoredAuthUser()).toBeNull()
    expect(readStoredAuthUserRaw()).toBeNull()

    window.localStorage.setItem(AUTH_USER_STORAGE, 'null')
    expect(readStoredAuthUser()).toBeNull()
  })

  it('menormalisasi peran aktif terhadap roles dari backend dan fail-closed bila tidak valid', () => {
    const konflik = { ...sampleUser, roles: ['ROLE_KEPSEK'], currentRole: 'admin' as const }
    expect(normalizeStoredUserRole(konflik)?.currentRole).toBe('kepsek')

    const tanpaRolesBackend = { ...sampleUser, roles: [], currentRole: 'admin' as const }
    expect(normalizeStoredUserRole(tanpaRolesBackend)?.currentRole).toBe('admin')

    const peranTidakValid = {
      ...sampleUser,
      roles: ['ROLE_TIDAK_DIKENAL'],
      currentRole: 'tidak-dikenal' as unknown as AuthUser['currentRole'],
    }
    expect(normalizeStoredUserRole(peranTidakValid)).toBeNull()

    window.localStorage.setItem(AUTH_USER_STORAGE, JSON.stringify(konflik))
    expect(readStoredAuthUser()?.currentRole).toBe('kepsek')
  })

  it('readStoredAuthUserRaw memprioritaskan sessionStorage hanya bila diminta', () => {
    window.localStorage.setItem(
      AUTH_USER_STORAGE,
      JSON.stringify({ ...sampleUser, nama: 'Dari Local' })
    )
    window.sessionStorage.setItem(
      AUTH_USER_STORAGE,
      JSON.stringify({ ...sampleUser, nama: 'Dari Session' })
    )

    expect(readStoredAuthUserRaw()?.nama).toBe('Dari Local')
    expect(readStoredAuthUserRaw({ includeSession: true })?.nama).toBe(
      'Dari Session'
    )
  })

  it('clearStoredAuthUser menghapus data di localStorage dan sessionStorage', () => {
    window.localStorage.setItem(AUTH_USER_STORAGE, JSON.stringify(sampleUser))
    window.sessionStorage.setItem(AUTH_USER_STORAGE, JSON.stringify(sampleUser))

    clearStoredAuthUser()

    expect(window.localStorage.getItem(AUTH_USER_STORAGE)).toBeNull()
    expect(window.sessionStorage.getItem(AUTH_USER_STORAGE)).toBeNull()
  })
})
