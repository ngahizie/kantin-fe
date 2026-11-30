import { createFileRoute, redirect } from '@tanstack/react-router'
import { LaporanPenjualanPage } from '@/features/laporan'
import { REPORT_URL_TO_JENIS_LAPORAN } from '@/components/layout/nav-utils'
import { useAuthStore } from '@/stores/auth-store'

export const Route = createFileRoute('/_authenticated/laporan/penjualan/')({
  beforeLoad: () => {
    const { hasRole } = useAuthStore.getState().auth
    if (
      !hasRole(
        ['pengelola', 'bendahara', 'tu', 'kepsek', 'admin'],
        [...REPORT_URL_TO_JENIS_LAPORAN['/laporan/penjualan']]
      )
    ) {
      throw redirect({
        to: '/403',
      })
    }
  },
  component: LaporanPenjualanPage,
})
