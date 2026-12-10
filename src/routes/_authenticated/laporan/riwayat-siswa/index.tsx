import { createFileRoute, redirect } from '@tanstack/react-router'
import { LaporanRiwayatSiswaPage } from '@/features/laporan'
import { REPORT_URL_TO_JENIS_LAPORAN } from '@/components/layout/nav-utils'
import { useAuthStore } from '@/stores/auth-store'

export const Route = createFileRoute('/_authenticated/laporan/riwayat-siswa/')({
  // Query param `siswaId` divalidasi oleh router: hanya bilangan bulat positif
  // yang diteruskan, nilai lain dibuang sehingga URL dinormalisasi otomatis.
  validateSearch: (search: Record<string, unknown>): { siswaId?: number } => {
    const parsed = Number(search.siswaId)
    return Number.isInteger(parsed) && parsed > 0 ? { siswaId: parsed } : {}
  },
  beforeLoad: () => {
    const { hasRole } = useAuthStore.getState().auth
    if (
      !hasRole(
        ['bendahara', 'tu', 'admin'],
        [...REPORT_URL_TO_JENIS_LAPORAN['/laporan/riwayat-siswa']]
      )
    ) {
      throw redirect({
        to: '/403',
      })
    }
  },
  component: LaporanRiwayatSiswaPage,
})
