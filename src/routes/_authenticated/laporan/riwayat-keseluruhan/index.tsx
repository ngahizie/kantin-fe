import { createFileRoute, redirect } from '@tanstack/react-router'
import { LaporanRiwayatKeseluruhanPage } from '@/features/laporan'
import { REPORT_URL_TO_JENIS_LAPORAN } from '@/components/layout/nav-utils'
import { useAuthStore } from '@/stores/auth-store'

export const Route = createFileRoute('/_authenticated/laporan/riwayat-keseluruhan/')({
  beforeLoad: () => {
    const { hasRole } = useAuthStore.getState().auth
    if (
      !hasRole(
        ['bendahara', 'tu', 'admin', 'kepsek'],
        [...REPORT_URL_TO_JENIS_LAPORAN['/laporan/riwayat-keseluruhan']]
      )
    ) {
      throw redirect({
        to: '/403',
      })
    }
  },
  component: LaporanRiwayatKeseluruhanPage,
})
