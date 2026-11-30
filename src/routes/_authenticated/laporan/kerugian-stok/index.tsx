import { createFileRoute, redirect } from '@tanstack/react-router'
import { LaporanKerugianStokPage } from '@/features/laporan'
import { REPORT_URL_TO_JENIS_LAPORAN } from '@/components/layout/nav-utils'
import { useAuthStore } from '@/stores/auth-store'

export const Route = createFileRoute('/_authenticated/laporan/kerugian-stok/')({
  beforeLoad: () => {
    const { hasRole } = useAuthStore.getState().auth
    if (
      !hasRole(
        ['pengelola', 'bendahara', 'kepsek'],
        [...REPORT_URL_TO_JENIS_LAPORAN['/laporan/kerugian-stok']]
      )
    ) {
      throw redirect({
        to: '/403',
      })
    }
  },
  component: LaporanKerugianStokPage,
})
