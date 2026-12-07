import { afterEach, describe, expect, it } from 'vitest'
import { type UserRole } from '@/lib/role-utils'
import { useAuthStore } from '@/stores/auth-store'
import { Route as DashboardIndexRoute } from './index'
import { Route as KategoriRoute } from './kategori/index'
import { Route as KontrolSiswaRoute } from './kontrol-siswa/index'
import { Route as LaporanCekSelisihRoute } from './laporan/cek-selisih/index'
import { Route as LaporanKerugianStokRoute } from './laporan/kerugian-stok/index'
import { Route as LaporanKeuntunganRoute } from './laporan/keuntungan/index'
import { Route as LaporanPenjualanRoute } from './laporan/penjualan/index'
import { Route as LaporanRekonsiliasiRoute } from './laporan/rekonsiliasi/index'
import { Route as LaporanRiwayatKeseluruhanRoute } from './laporan/riwayat-keseluruhan/index'
import { Route as LaporanRiwayatSiswaRoute } from './laporan/riwayat-siswa/index'
import { Route as LaporanSaldoSiswaRoute } from './laporan/saldo-siswa/index'
import { Route as MenuDetailRoute } from './menu/$menuId'
import { Route as MenuRoute } from './menu/index'
import { Route as PengaturanRoute } from './pengaturan/index'
import { Route as TitikKasirRoute } from './pengaturan/titik-kasir/index'
import { Route as SaldoKoreksiRoute } from './saldo/koreksi/index'
import { Route as SiswaRoute } from './siswa/index'
import { Route as StokInventarisRoute } from './stok/inventaris/index'
import { Route as StokKartuRoute } from './stok/kartu/index'
import { Route as TuTopupRoute } from './tu/topup/index'

const ALL_ROLES: readonly UserRole[] = [
  'admin',
  'pengelola',
  'tu',
  'bendahara',
  'kepsek',
  'kasir',
]

const BACKEND_ROLE_MAP: Record<UserRole, string> = {
  admin: 'ROLE_ADMIN_SEKOLAH',
  pengelola: 'ROLE_PENGELOLA_KANTIN',
  tu: 'ROLE_TU_SEKOLAH',
  bendahara: 'ROLE_BENDAHARA',
  kepsek: 'ROLE_KEPSEK',
  kasir: 'ROLE_PETUGAS_KANTIN',
}

interface GuardableRoute {
  options: {
    beforeLoad?: (ctx: never) => unknown
  }
}

function makeValidJwt(): string {
  const exp = Math.floor(Date.now() / 1000) + 3600
  return `header.${btoa(JSON.stringify({ exp }))}.sig`
}

function setActiveUser(role: UserRole, allowedReports?: string[]): void {
  const { auth } = useAuthStore.getState()
  auth.setAccessToken(makeValidJwt())
  auth.setUser({
    userId: `user-${role}`,
    nama: `Pengguna ${role}`,
    email: `${role}@skoolia.id`,
    username: `${role}10`,
    sekolahId: 10,
    sekolahNama: 'PAUD SKOOLIA',
    roles: [BACKEND_ROLE_MAP[role]],
    currentRole: role,
    allowedReports,
  })
}

function captureBeforeLoadError(route: GuardableRoute, href: string): unknown {
  try {
    route.options.beforeLoad?.({ location: { href } } as never)
    return null
  } catch (err) {
    return err
  }
}

function expectRedirectTo(route: GuardableRoute, href: string, target: string): void {
  const thrown = captureBeforeLoadError(route, href)
  expect(thrown, `Seharusnya ${href} redirect ke ${target}`).not.toBeNull()
  expect(JSON.stringify(thrown)).toContain(target)
}

interface NonReportRouteCase {
  path: string
  route: GuardableRoute
  allowedRoles: readonly UserRole[]
  checksAuthDirectly?: boolean
}

const NON_REPORT_ROUTES: readonly NonReportRouteCase[] = [
  {
    path: '/saldo/koreksi',
    route: SaldoKoreksiRoute,
    allowedRoles: ['bendahara', 'kepsek'],
  },
  {
    path: '/tu/topup',
    route: TuTopupRoute,
    allowedRoles: ['tu'],
    checksAuthDirectly: true,
  },
  {
    path: '/stok/inventaris',
    route: StokInventarisRoute,
    allowedRoles: ['pengelola', 'bendahara'],
  },
  {
    path: '/stok/kartu',
    route: StokKartuRoute,
    allowedRoles: ['pengelola', 'bendahara'],
    checksAuthDirectly: true,
  },
  {
    path: '/menu',
    route: MenuRoute,
    allowedRoles: ['pengelola'],
  },
  {
    path: '/menu/123',
    route: MenuDetailRoute,
    allowedRoles: ['pengelola'],
  },
  {
    path: '/kategori',
    route: KategoriRoute,
    allowedRoles: ['pengelola'],
    checksAuthDirectly: true,
  },
  {
    path: '/kontrol-siswa',
    route: KontrolSiswaRoute,
    allowedRoles: ['admin'],
  },
  {
    path: '/siswa',
    route: SiswaRoute,
    allowedRoles: ['admin'],
  },
  {
    path: '/pengaturan',
    route: PengaturanRoute,
    allowedRoles: ['admin'],
  },
  {
    path: '/pengaturan/titik-kasir',
    route: TitikKasirRoute,
    allowedRoles: ['admin'],
  },
]

interface ReportRouteCase {
  path: string
  route: GuardableRoute
  allowedRoles: readonly UserRole[]
  requiredReportCode: string
  redirectTargetWhenAuthorized?: string
}

const REPORT_ROUTES: readonly ReportRouteCase[] = [
  {
    path: '/laporan/cek-selisih',
    route: LaporanCekSelisihRoute,
    allowedRoles: ['bendahara', 'tu', 'admin', 'kepsek'],
    requiredReportCode: 'REKONSILIASI',
  },
  {
    path: '/laporan/penjualan',
    route: LaporanPenjualanRoute,
    allowedRoles: ['pengelola', 'bendahara', 'tu', 'kepsek', 'admin'],
    requiredReportCode: 'PENJUALAN',
  },
  {
    path: '/laporan/keuntungan',
    route: LaporanKeuntunganRoute,
    allowedRoles: ['pengelola', 'bendahara', 'kepsek'],
    requiredReportCode: 'PENJUALAN',
  },
  {
    path: '/laporan/kerugian-stok',
    route: LaporanKerugianStokRoute,
    allowedRoles: ['pengelola', 'bendahara', 'kepsek'],
    requiredReportCode: 'KERUGIAN_STOK',
  },
  {
    path: '/laporan/saldo-siswa',
    route: LaporanSaldoSiswaRoute,
    allowedRoles: ['bendahara', 'tu', 'admin', 'kepsek'],
    requiredReportCode: 'SALDO_MENGENDAP',
  },
  {
    path: '/laporan/riwayat-keseluruhan',
    route: LaporanRiwayatKeseluruhanRoute,
    allowedRoles: ['bendahara', 'tu', 'admin', 'kepsek'],
    requiredReportCode: 'RIWAYAT_TRANSAKSI',
  },
  {
    path: '/laporan/riwayat-siswa',
    route: LaporanRiwayatSiswaRoute,
    allowedRoles: ['bendahara', 'tu', 'admin'],
    requiredReportCode: 'PER_SISWA',
  },
  {
    path: '/laporan/rekonsiliasi',
    route: LaporanRekonsiliasiRoute,
    allowedRoles: ['bendahara', 'tu', 'admin', 'kepsek'],
    requiredReportCode: 'REKONSILIASI',
    redirectTargetWhenAuthorized: '/laporan/cek-selisih',
  },
]

describe('Matriks Route Guard _authenticated', () => {
  afterEach(() => {
    useAuthStore.getState().auth.reset()
  })

  it('mengarahkan kasir dari dashboard / ke /kasir dan mengizinkan peran backoffice lainnya', () => {
    setActiveUser('kasir')
    expectRedirectTo(DashboardIndexRoute, '/', '/kasir')

    for (const role of ALL_ROLES.filter((r) => r !== 'kasir')) {
      setActiveUser(role)
      expect(() =>
        DashboardIndexRoute.options.beforeLoad?.({ location: { href: '/' } } as never)
      ).not.toThrow()
    }
  })

  it.each(NON_REPORT_ROUTES.filter((item) => item.checksAuthDirectly))(
    'mengarahkan sesi belum login pada $path ke /sign-in',
    ({ path, route }) => {
      useAuthStore.getState().auth.reset()
      expectRedirectTo(route, path, '/sign-in')
    }
  )

  it.each(NON_REPORT_ROUTES)(
    'menegakkan batas peran pada $path (izinkan $allowedRoles)',
    ({ path, route, allowedRoles }) => {
      for (const role of allowedRoles) {
        setActiveUser(role)
        expect(() =>
          route.options.beforeLoad?.({ location: { href: path } } as never)
        ).not.toThrow()
      }

      const forbiddenRoles = ALL_ROLES.filter((r) => !allowedRoles.includes(r))
      for (const role of forbiddenRoles) {
        setActiveUser(role)
        expectRedirectTo(route, path, '/403')
      }
    }
  )

  it.each(REPORT_ROUTES)(
    'menegakkan peran dan laporanDiizinkan pada $path',
    ({
      path,
      route,
      allowedRoles,
      requiredReportCode,
      redirectTargetWhenAuthorized,
    }) => {
      for (const role of allowedRoles) {
        setActiveUser(role, [requiredReportCode])
        if (redirectTargetWhenAuthorized) {
          expectRedirectTo(route, path, redirectTargetWhenAuthorized)
        } else {
          expect(() =>
            route.options.beforeLoad?.({ location: { href: path } } as never)
          ).not.toThrow()
        }

        // Peran yang cocok tetapi tidak memiliki kode laporan dari /api/auth/me tetap ditolak -> /403
        setActiveUser(role, ['LAPORAN_LAIN'])
        expectRedirectTo(route, path, '/403')
      }

      const forbiddenRoles = ALL_ROLES.filter((r) => !allowedRoles.includes(r))
      for (const role of forbiddenRoles) {
        setActiveUser(role, [requiredReportCode])
        expectRedirectTo(route, path, '/403')
      }
    }
  )
})
