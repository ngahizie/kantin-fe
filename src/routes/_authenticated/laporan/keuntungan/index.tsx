import { createFileRoute, redirect } from '@tanstack/react-router'
import { LaporanLabaKotorPage } from '@/features/laporan'
import { REPORT_URL_TO_JENIS_LAPORAN } from '@/components/layout/nav-utils'
import { useAuthStore } from '@/stores/auth-store'

export const Route = createFileRoute('/_authenticated/laporan/keuntungan/')({
  beforeLoad: () => {
    const { hasRole } = useAuthStore.getState().auth
    if (
      !hasRole(
        ['pengelola', 'bendahara', 'kepsek'],
        [...REPORT_URL_TO_JENIS_LAPORAN['/laporan/keuntungan']]
      )
    ) {
      throw redirect({
        to: '/403',
      })
    }
  },
  component: LaporanLabaKotorPage,
})
