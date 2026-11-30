import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { userEvent } from 'vitest/browser'
import { toast } from 'sonner'
import { laporanApi } from '../api/laporan-api'
import { LaporanRiwayatKeseluruhanPage } from '../laporan-riwayat-keseluruhan-page'

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, ...props }: { children?: ReactNode; to?: string }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}))

vi.mock('@/components/layout/header', () => ({
  Header: ({ children }: { children: ReactNode }) => <header>{children}</header>,
}))

vi.mock('@/components/layout/header-actions', () => ({
  HeaderBreadcrumb: () => <div>Breadcrumb</div>,
  HeaderActions: () => <div>Actions</div>,
}))

vi.mock('@/components/layout/main', () => ({
  Main: ({ children }: { children: ReactNode }) => <main>{children}</main>,
}))

describe('LaporanRiwayatKeseluruhanPage — Ekspor Excel via BE (#240)', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  function mockRiwayatData() {
    vi.spyOn(laporanApi, 'getRiwayatTransaksiKeseluruhan').mockResolvedValueOnce([
      {
        id: 'trx-1',
        waktu: '2026-11-30T08:15:00+07:00',
        jenis: 'BELANJA',
        arah: 'DEBIT',
        nominal: 12000,
        saldoSetelah: 38000,
        titikKasir: 'Kasir Utama',
        petugas: 'Siti',
        referensiId: 'TRX-001',
        keterangan: 'Nasi Goreng',
        siswaId: 101,
        siswaNama: 'Raka Aditya',
        siswaNis: '24250101',
        siswaKelas: '7A',
        items: [{ nama: 'Nasi Goreng', qty: 1, harga: 12000, subtotal: 12000 }],
      },
    ])
  }

  it('memanggil laporanApi.eksporExcel dengan jenis RIWAYAT_TRANSAKSI saat Ekspor -> Excel diklik', async () => {
    mockRiwayatData()
    const eksporSpy = vi
      .spyOn(laporanApi, 'eksporExcel')
      .mockResolvedValueOnce('Laporan_RIWAYAT_TRANSAKSI.xlsx')
    const successSpy = vi.spyOn(toast, 'success').mockImplementation(() => '')

    const screen = await render(<LaporanRiwayatKeseluruhanPage />)
    await expect.element(screen.getByText('Raka Aditya')).toBeInTheDocument()

    await userEvent.click(screen.getByTestId('btn-laporan-export'))
    await userEvent.click(screen.getByTestId('btn-export-excel-option'))

    await vi.waitFor(() => {
      expect(eksporSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          jenis: 'RIWAYAT_TRANSAKSI',
          tanggal: expect.any(String),
        })
      )
    })
    expect(successSpy).toHaveBeenCalledWith(
      'Ekspor Excel Berhasil',
      expect.anything()
    )
  })

  it('menampilkan pesan error yang jelas dan tidak memunculkan toast sukses bila ekspor BE gagal (403/503/timeout)', async () => {
    mockRiwayatData()
    vi.spyOn(laporanApi, 'eksporExcel').mockRejectedValueOnce({
      response: { status: 403, data: { message: 'Peran tidak berhak mengekspor laporan ini' } },
    })
    const successSpy = vi.spyOn(toast, 'success').mockImplementation(() => '')
    const errorSpy = vi.spyOn(toast, 'error').mockImplementation(() => '')

    const screen = await render(<LaporanRiwayatKeseluruhanPage />)
    await expect.element(screen.getByText('Raka Aditya')).toBeInTheDocument()

    await userEvent.click(screen.getByTestId('btn-laporan-export'))
    await userEvent.click(screen.getByTestId('btn-export-excel-option'))

    await vi.waitFor(() => {
      expect(errorSpy).toHaveBeenCalledWith(
        'Gagal Ekspor',
        expect.objectContaining({
          description: 'Peran tidak berhak mengekspor laporan ini',
        })
      )
    })
    expect(successSpy).not.toHaveBeenCalled()
  })
})
