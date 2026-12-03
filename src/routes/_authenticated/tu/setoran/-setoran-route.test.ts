import { afterEach, describe, expect, it } from 'vitest'
import { useAuthStore } from '@/stores/auth-store'
import { Route } from './index'

describe('Route guard /tu/setoran (Issue #278)', () => {
  afterEach(() => {
    useAuthStore.getState().auth.reset()
  })

  it('mengarahkan peran admin ke /403 karena endpoint setoran hanya untuk TU/Bendahara', () => {
    useAuthStore.getState().auth.setUser({
      userId: '1',
      nama: 'Admin Sekolah',
      email: 'admin@skoolia.id',
      username: 'admin10',
      sekolahId: 10,
      sekolahNama: 'PAUD SKOOLIA',
      roles: ['ROLE_ADMIN'],
      currentRole: 'admin',
    })

    let thrown: unknown
    try {
      Route.options.beforeLoad?.({
        location: { href: '/tu/setoran' },
      } as never)
      expect.fail('Seharusnya redirect ke /403')
    } catch (err) {
      thrown = err
    }

    expect(JSON.stringify(thrown)).toContain('/403')
  })

  it('mengizinkan peran tu dan bendahara mengakses /tu/setoran', () => {
    useAuthStore.getState().auth.setUser({
      userId: '2',
      nama: 'Petugas TU',
      email: 'tu@skoolia.id',
      username: 'tu10',
      sekolahId: 10,
      sekolahNama: 'PAUD SKOOLIA',
      roles: ['ROLE_TU_SEKOLAH'],
      currentRole: 'tu',
    })

    expect(() =>
      Route.options.beforeLoad?.({
        location: { href: '/tu/setoran' },
      } as never)
    ).not.toThrow()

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
        location: { href: '/tu/setoran' },
      } as never)
    ).not.toThrow()
  })
})
