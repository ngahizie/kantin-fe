import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { useAuthStore } from '@/stores/auth-store'
import { useRoleStore } from '@/stores/use-role-store'
import { laporanApi } from '../api/laporan-api'
import { LaporanSaldoMengendapPage } from '../laporan-saldo-mengendap-page'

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

describe('LaporanSaldoMengendapPage — Keselarasan Kolom TableFooter', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    useRoleStore.setState({ currentRole: null })
    useAuthStore.getState().auth.reset()
  })

  it('menyejajarkan colSpan TableFooter tepat 9 kolom sesuai TableHeader (Saldo Terkini & Belanja Hari Ini)', async () => {
    useRoleStore.setState({ currentRole: 'bendahara' })

    vi.spyOn(laporanApi, 'getSaldoMengendap').mockResolvedValueOnce({
      total: 125000,
      saldoSiswa: 125000,
      jumlahSiswa: 2,
    })

    vi.spyOn(laporanApi, 'getSiswaSaldoList').mockResolvedValueOnce([
      {
        siswaId: 101,
        nis: '2026001',
        nama: 'Budi Santoso',
        kelas: 'X IPA 1',
        saldo: 75000,
        limitHarian: 25000,
        belanjaHariIni: 15000,
        isBlocked: false,
        parentName: 'Pak Santoso',
        parentPhone: '08123456789',
      },
      {
        siswaId: 102,
        nis: '2026002',
        nama: 'Siti Rahmawati',
        kelas: 'X IPA 2',
        saldo: 50000,
        limitHarian: 0,
        belanjaHariIni: 10000,
        isBlocked: false,
        parentName: 'Bu Rahma',
        parentPhone: '08129876543',
      },
    ])

    const screen = await render(<LaporanSaldoMengendapPage />)

    await expect
      .element(screen.getByText('Subtotal Saldo (Baris Ditampilkan):'))
      .toBeInTheDocument()

    const headerCells = Array.from(
      screen.container.querySelectorAll('thead tr th')
    )
    const footerCells = Array.from(
      screen.container.querySelectorAll('tfoot tr td')
    ) as HTMLTableCellElement[]

    expect(headerCells.length).toBe(9)
    const totalFooterSpan = footerCells.reduce(
      (sum, cell) => sum + (cell.colSpan || 1),
      0
    )
    expect(totalFooterSpan).toBe(headerCells.length)

    // Hitung indeks kolom aktual tiap sel footer dan cocokkan dengan teks header-nya
    let colOffset = 0
    const columnMap = footerCells.map((cell) => {
      const startCol = colOffset
      const span = cell.colSpan || 1
      colOffset += span
      return {
        startCol,
        span,
        header: headerCells[startCol]?.textContent?.trim(),
        text: cell.textContent?.trim(),
      }
    })

    expect(columnMap[0]).toMatchObject({ startCol: 0, span: 3 })
    expect(columnMap[1]).toMatchObject({
      startCol: 3,
      header: 'Saldo Terkini',
    })
    expect(columnMap[1].text).toMatch(/125\.000/)
    expect(columnMap[2]).toMatchObject({
      startCol: 4,
      header: 'Limit Harian',
      text: '-',
    })
    expect(columnMap[3]).toMatchObject({
      startCol: 5,
      header: 'Belanja Hari Ini',
    })
    expect(columnMap[3].text).toMatch(/25\.000/)
    expect(columnMap[4]).toMatchObject({ startCol: 6, span: 3 })
  })
})
