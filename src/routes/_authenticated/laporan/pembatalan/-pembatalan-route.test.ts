import { describe, expect, it, vi } from 'vitest'
import apiClient from '@/lib/api-client'
import { useAuthStore } from '@/stores/auth-store'
import { Route } from './index'

describe('Route guard /laporan/pembatalan (Issue #237)', () => {
  it('mengarahkan peran kepsek ke /403 tanpa memanggil API /api/laporan/pembatalan', () => {
    const getSpy = vi.spyOn(apiClient, 'get')

    useAuthStore.getState().auth.setUser({
      userId: '11',
      nama: 'Kepala Sekolah',
      email: 'kepsek10',
      username: 'kepsek10',
      sekolahId: 10,
      sekolahNama: 'PAUD SKOOLIA',
      roles: ['ROLE_KEPSEK'],
      currentRole: 'admin' as never,
    })

    let thrown: unknown
    try {
      Route.options.beforeLoad?.({ location: { href: '/laporan/pembatalan' } } as never)
      expect.fail('Seharusnya redirect ke /403')
    } catch (err) {
      thrown = err
    }

    expect(JSON.stringify(thrown)).toContain('/403')
    expect(getSpy).not.toHaveBeenCalled()
    getSpy.mockRestore()
  })

  it('menghormati daftar laporanDiizinkan dari /api/auth/me pada route guard', () => {
    useAuthStore.getState().auth.setUser({
      userId: '12',
      nama: 'Bendahara',
      email: 'bendahara10',
      username: 'bendahara10',
      sekolahId: 10,
      sekolahNama: 'PAUD SKOOLIA',
      roles: ['ROLE_BENDAHARA'],
      currentRole: 'bendahara',
      allowedReports: ['PENJUALAN', 'REKONSILIASI'],
    })

    let thrown: unknown
    try {
      Route.options.beforeLoad?.({ location: { href: '/laporan/pembatalan' } } as never)
      expect.fail('Seharusnya redirect ke /403 karena PEMBATALAN tidak ada di allowedReports')
    } catch (err) {
      thrown = err
    }
    expect(JSON.stringify(thrown)).toContain('/403')
  })
})
