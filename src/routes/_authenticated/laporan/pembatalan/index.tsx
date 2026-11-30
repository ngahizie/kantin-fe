import { createFileRoute, redirect } from '@tanstack/react-router'
import { LaporanPembatalanPage } from '@/features/laporan'
import { REPORT_URL_TO_JENIS_LAPORAN } from '@/components/layout/nav-utils'
import { useAuthStore } from '@/stores/auth-store'

export const Route = createFileRoute('/_authenticated/laporan/pembatalan/')({
  beforeLoad: () => {
    const { hasRole } = useAuthStore.getState().auth
    if (
      !hasRole(
        ['admin', 'bendahara', 'tu'],
        [...REPORT_URL_TO_JENIS_LAPORAN['/laporan/pembatalan']]
      )
    ) {
      throw redirect({
        to: '/403',
      })
    }
  },
  component: LaporanPembatalanPage,
})
