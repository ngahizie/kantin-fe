import { createFileRoute, redirect } from '@tanstack/react-router'
import { LaporanSaldoMengendapPage } from '@/features/laporan'
import { REPORT_URL_TO_JENIS_LAPORAN } from '@/components/layout/nav-utils'
import { useAuthStore } from '@/stores/auth-store'

export const Route = createFileRoute(
  '/_authenticated/laporan/saldo-siswa/'
)({
  beforeLoad: () => {
    const { hasRole } = useAuthStore.getState().auth
    if (
      !hasRole(
        ['bendahara', 'tu', 'admin', 'kepsek'],
        [...REPORT_URL_TO_JENIS_LAPORAN['/laporan/saldo-siswa']]
      )
    ) {
      throw redirect({
        to: '/403',
      })
    }
  },
  component: LaporanSaldoMengendapPage,
})
