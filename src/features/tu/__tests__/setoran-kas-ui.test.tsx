import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { userEvent } from 'vitest/browser'
import apiClient from '@/lib/api-client'
import { formatDateIso } from '@/lib/formatters'
import { laporanApi } from '@/features/laporan/api/laporan-api'
import { useAuthStore } from '@/stores/auth-store'
import { saveTopupTransaction } from '../saldo-storage'
import { SetoranKasPage } from '../setoran-kas-page'

vi.mock('@/components/layout/header', () => ({
  Header: ({ children }: { children?: React.ReactNode }) => <header>{children}</header>,
}))

vi.mock('@/components/layout/header-actions', () => ({
  HeaderBreadcrumb: () => <div data-testid='breadcrumb' />,
  HeaderActions: () => <div data-testid='header-actions' />,
}))

describe('SetoranKasPage RBAC, SSOT Kosong, Imutabilitas & Cetak Berita Acara', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.restoreAllMocks()
  })

  afterEach(() => {
    localStorage.clear()
    vi.restoreAllMocks()
    useAuthStore.getState().auth.reset()
  })

  it('tidak jatuh ke fallback localStorage ketika backend mengembalikan 200 []', async () => {
    const todayStr = formatDateIso(new Date())
    useAuthStore.getState().auth.setUser({
      userId: 5,
      nama: 'Bendahara Sekolah',
      email: 'bendahara@skoolia.id',
      sekolahId: 10,
      sekolahNama: 'SMA 1',
      roles: ['ROLE_BENDAHARA'],
      currentRole: 'bendahara',
    })

    // Simulasikan ada cache topup lokal lama di localStorage
    saveTopupTransaction(
      {
        id: 'TOP-LOKAL-1',
        waktu: `${todayStr}T09:00:00+07:00`,
        siswa_nama: 'Siswa Lokal',
        siswa_info: '10A',
        nominal: 75000,
        penyetor: 'TU Lokal',
        referensi_id: 'REF-LOKAL-1',
        tanggal: todayStr,
        petugas_id: 2,
      },
      10
    )

    vi.spyOn(laporanApi, 'getSetoranTu').mockResolvedValue([])

    const screen = await render(<SetoranKasPage />)

    await expect
      .element(
        screen.getByText(/Tidak ada data setoran kas TU untuk tanggal dan filter ini\./)
      )
      .toBeInTheDocument()
    expect(screen.container.textContent).not.toContain('75.000')
  })

  it('tidak menampilkan tombol Terima Kas dan tidak fallback localStorage saat role admin (403 BE)', async () => {
    const todayStr = formatDateIso(new Date())
    useAuthStore.getState().auth.setUser({
      userId: 1,
      nama: 'Admin Sekolah',
      email: 'admin@skoolia.id',
      sekolahId: 10,
      sekolahNama: 'SMA 1',
      roles: ['ROLE_ADMIN_SEKOLAH'],
      currentRole: 'admin',
    })

    saveTopupTransaction(
      {
        id: 'TOP-ADMIN-1',
        waktu: `${todayStr}T09:00:00+07:00`,
        siswa_nama: 'Siswa Admin',
        siswa_info: '10B',
        nominal: 50000,
        penyetor: 'TU',
        referensi_id: 'REF-ADMIN-1',
        tanggal: todayStr,
        petugas_id: 2,
      },
      10
    )

    vi.spyOn(apiClient, 'get').mockRejectedValue({
      response: { status: 403, data: { message: 'Forbidden' } },
    })

    const screen = await render(<SetoranKasPage />)

    await expect
      .element(
        screen.getByText(/Tidak ada data setoran kas TU untuk tanggal dan filter ini\./)
      )
      .toBeInTheDocument()
    await expect
      .element(screen.getByRole('button', { name: /Terima Kas/i }))
      .not.toBeInTheDocument()
  })

  it('menyembunyikan tombol Ubah Kas pada baris terkonfirmasi dan mencetak Rp 0 (bukan total_sistem) pada Berita Acara saat uang_fisik === 0', async () => {
    const todayStr = formatDateIso(new Date())
    useAuthStore.getState().auth.setUser({
      userId: 5,
      nama: 'Bendahara Sekolah',
      email: 'bendahara@skoolia.id',
      sekolahId: 10,
      sekolahNama: 'SMA 1',
      roles: ['ROLE_BENDAHARA'],
      currentRole: 'bendahara',
    })

    vi.spyOn(laporanApi, 'getSetoranTu').mockResolvedValue([
      {
        petugasId: 2,
        tanggal: todayStr,
        totalTopup: 50000,
        jumlahDisetor: 0,
        selisih: 50000,
        referensiId: 'BA-SETORAN-20261208-2',
      },
    ])

    const screen = await render(<SetoranKasPage />)

    await expect.element(screen.getByText('BA-SETORAN-20261208-2')).toBeInTheDocument()
    await expect
      .element(screen.getByRole('button', { name: /Ubah Kas/i }))
      .not.toBeInTheDocument()

    await userEvent.click(
      screen.getByRole('button', { name: /Cetak Berita Acara Setoran Kas/i })
    )

    const dialog = await screen.getByRole('dialog').element()
    expect(dialog.textContent).toContain('Total Uang Fisik Disetor:')
    expect(dialog.textContent).toMatch(/Total Uang Fisik Disetor:\s*Rp\s*0(?=[^\d]|$)/)
    expect(dialog.textContent).not.toMatch(/Total Uang Fisik Disetor:\s*Rp\s*50\.000/)
    expect(dialog.textContent).toMatch(/Selisih Kas Fisik:\s*-Rp\s*50\.000/)
  })
})
