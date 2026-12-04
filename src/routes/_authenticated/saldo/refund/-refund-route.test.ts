import { afterEach, describe, expect, it } from 'vitest'
import { useAuthStore } from '@/stores/auth-store'
import { Route } from './index'

describe('Route guard /saldo/refund', () => {
  afterEach(() => {
    useAuthStore.getState().auth.reset()
  })

  it('mengarahkan peran tu, admin, kasir, dan pengelola ke /403 sesuai PRD §9.6 & sidebar', () => {
    const forbiddenUsers = [
      {
        userId: '2',
        nama: 'Petugas TU',
        email: 'tu@skoolia.id',
        username: 'tu10',
        roles: ['ROLE_TU_SEKOLAH'],
        currentRole: 'tu' as const,
      },
      {
        userId: '1',
        nama: 'Admin Sekolah',
        email: 'admin@skoolia.id',
        username: 'admin10',
        roles: ['ROLE_ADMIN'],
        currentRole: 'admin' as const,
      },
      {
        userId: '4',
        nama: 'Kasir POS',
        email: 'kasir@skoolia.id',
        username: 'kasir10',
        roles: ['ROLE_PETUGAS_KANTIN'],
        currentRole: 'kasir' as const,
      },
      {
        userId: '5',
        nama: 'Pengelola Kantin',
        email: 'pengelola@skoolia.id',
        username: 'pengelola10',
        roles: ['ROLE_PENGELOLA_KANTIN'],
        currentRole: 'pengelola' as const,
      },
    ]

    for (const user of forbiddenUsers) {
      useAuthStore.getState().auth.setUser({
        ...user,
        sekolahId: 10,
        sekolahNama: 'PAUD SKOOLIA',
      })

      let thrown: unknown
      try {
        Route.options.beforeLoad?.({
          location: { href: '/saldo/refund' },
        } as never)
        expect.fail(`Seharusnya redirect ke /403 untuk peran ${user.currentRole}`)
      } catch (err) {
        thrown = err
      }

      expect(JSON.stringify(thrown)).toContain('/403')
    }
  })

  it('mengizinkan peran bendahara dan kepsek mengakses /saldo/refund', () => {
    useAuthStore.getState().auth.setUser({
      userId: '3',
      nama: 'Bendahara',
      email: 'bendahara@skoolia.id',
      username: 'bendahara10',
      sekolahId: 10,
      sekolahNama: 'PAUD SKOOLIA',
      roles: ['ROLE_BENDAHARA'],
      currentRole: 'bendahara',
    })

    expect(() =>
      Route.options.beforeLoad?.({
        location: { href: '/saldo/refund' },
      } as never)
    ).not.toThrow()

    useAuthStore.getState().auth.setUser({
      userId: '6',
      nama: 'Kepala Sekolah',
      email: 'kepsek@skoolia.id',
      username: 'kepsek10',
      sekolahId: 10,
      sekolahNama: 'PAUD SKOOLIA',
      roles: ['ROLE_KEPSEK'],
      currentRole: 'kepsek',
    })

    expect(() =>
      Route.options.beforeLoad?.({
        location: { href: '/saldo/refund' },
      } as never)
    ).not.toThrow()
  })
})
