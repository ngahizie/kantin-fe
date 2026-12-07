import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page, userEvent } from 'vitest/browser'
import { KartuStokPage } from '../kartu-stok-page'
import { stokApi } from '../api/stok-api'
import { clearStokAuditLogs, getStokAuditLogs } from '../api/stok-audit'
import { laporanApi } from '@/features/laporan/api/laporan-api'
import { katalogApi } from '@/features/katalog/api/katalog-api'
import type { MenuItem } from '@/features/katalog/types'

let mockSearchParams: { menuId?: unknown } = { menuId: '1' }

vi.mock('@tanstack/react-router', () => ({
  useSearch: () => mockSearchParams,
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
}))

vi.mock('@/components/layout/header', () => ({
  Header: ({ children }: { children: React.ReactNode }) => (
    <header>{children}</header>
  ),
}))

vi.mock('@/components/layout/main', () => ({
  Main: ({ children }: { children: React.ReactNode }) => (
    <main>{children}</main>
  ),
}))

vi.mock('@/components/profile-dropdown', () => ({
  ProfileDropdown: () => <div>Profile</div>,
}))

vi.mock('@/components/theme-switch', () => ({
  ThemeSwitch: () => <div>Theme</div>,
}))

describe('KartuStokPage — Tampilan Total Masuk & Total Keluar tanpa +/-', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    clearStokAuditLogs()
    mockSearchParams = { menuId: '1' }
  })

  it('menampilkan angka Total Masuk/Total Keluar dan kolom Masuk/Keluar tanpa awalan + atau -', async () => {
    vi.spyOn(katalogApi, 'getMenuList').mockResolvedValueOnce([
      {
        id: 1,
        nama: 'Nasi Goreng Spesial',
        kategoriId: 1,
        hargaJual: 15000,
        stokBerjalan: 15,
        stokMinimum: 5,
        satuan: 'Porsi',
        aktif: true,
      },
    ] as unknown as MenuItem[])

    vi.spyOn(stokApi, 'getStokMenu').mockResolvedValueOnce({
      menuId: 1,
      stok: 15,
      stokMinimum: 5,
      hpp: 10000,
      nilaiPersediaan: 150000,
      menipis: false,
    })

    vi.spyOn(laporanApi, 'getKartuStok').mockResolvedValueOnce({
      menuId: 1,
      namaMenu: 'Nasi Goreng Spesial',
      satuan: 'Porsi',
      stokSekarang: 15,
      mutasi: [
        {
          id: 101,
          arah: 'MASUK',
          jenis: 'BARANG_MASUK',
          qty: 50,
          stokSetelah: 50,
          referensiId: 'BM-20261112-001',
          waktu: '2026-11-12T07:00:00+07:00',
        },
        {
          id: 102,
          arah: 'KELUAR',
          jenis: 'PENJUALAN',
          qty: 35,
          stokSetelah: 15,
          referensiId: 'TRX-20261112-001',
          waktu: '2026-11-12T08:00:00+07:00',
        },
      ],
    })

    const screen = await render(<KartuStokPage />)

    await expect.element(screen.getByText('BM-20261112-001')).toBeInTheDocument()

    // KPI Cards Total Masuk & Total Keluar harus bersih tanpa tanda +/-
    const totalMasukHeading = screen.getByText('Total Masuk').element().nextElementSibling
    const totalKeluarHeading = screen.getByText('Total Keluar').element().nextElementSibling
    expect(totalMasukHeading?.textContent?.trim()).toBe('50')
    expect(totalKeluarHeading?.textContent?.trim()).toBe('35')
    await expect
      .element(screen.getByText('+50', { exact: true }))
      .not.toBeInTheDocument()
    await expect
      .element(screen.getByText('-35', { exact: true }))
      .not.toBeInTheDocument()

    // Kolom terpisah Masuk & Keluar pada tabel juga tidak memakai +/-
    const rows = Array.from(screen.container.querySelectorAll('tbody tr'))
    expect(rows).toHaveLength(2)
    expect(rows[0]?.children[3]?.textContent?.trim()).toBe('Nasi Goreng Spesial')
    expect(rows[0]?.children[5]?.textContent?.trim()).toBe('50')
    expect(rows[0]?.children[6]?.textContent?.trim()).toBe('-')
    expect(rows[1]?.children[3]?.textContent?.trim()).toBe('Nasi Goreng Spesial')
    expect(rows[1]?.children[5]?.textContent?.trim()).toBe('-')
    expect(rows[1]?.children[6]?.textContent?.trim()).toBe('35')
  })

  it('membatasi tinggi dropdown filter menu maksimal 5 item dan bisa di-scroll (Issue #232)', async () => {
    const manyMenus = Array.from({ length: 8 }, (_, idx) => ({
      id: idx + 1,
      nama: `Menu Uji ${idx + 1}`,
      kategoriId: 1,
      hargaJual: 10000,
      stokBerjalan: 10,
      stokMinimum: 2,
      satuan: 'Porsi',
      aktif: true,
    })) as unknown as MenuItem[]

    vi.spyOn(katalogApi, 'getMenuList').mockResolvedValueOnce(manyMenus)
    vi.spyOn(stokApi, 'getStokMenu').mockResolvedValueOnce({
      menuId: 1,
      stok: 10,
      stokMinimum: 2,
      hpp: 7000,
      nilaiPersediaan: 70000,
      menipis: false,
    })
    vi.spyOn(laporanApi, 'getKartuStok').mockResolvedValueOnce({
      menuId: 1,
      namaMenu: 'Menu Uji 1',
      satuan: 'Porsi',
      stokSekarang: 10,
      mutasi: [],
    })

    const screen = await render(<KartuStokPage />)
    const trigger = screen.getByLabelText('Filter menu kartu stok')
    await userEvent.click(trigger)

    const listbox = page.getByRole('listbox')
    await expect.element(listbox).toBeInTheDocument()

    const listboxEl = listbox.element() as HTMLElement
    expect(listboxEl.className).toContain('max-h-[180px]')
    expect(listboxEl.className).toContain('overflow-y-auto')
    await expect.element(page.getByRole('option', { name: 'Menu Uji 8' })).toBeInTheDocument()
  })

  it('menampilkan 2 opsi ekspor (Excel & PDF) saat filter Semua Menu dan memanggil eksporExcel jenis MUTASI_STOK + audit STOK_EXPORT_EXCEL (Issue #296)', async () => {
    mockSearchParams = {}

    vi.spyOn(katalogApi, 'getMenuList').mockResolvedValueOnce([
      {
        id: 1,
        nama: 'Nasi Goreng Spesial',
        kategoriId: 1,
        hargaJual: 15000,
        stokBerjalan: 15,
        stokMinimum: 5,
        satuan: 'Porsi',
        aktif: true,
      },
      {
        id: 2,
        nama: 'Es Teh Manis',
        kategoriId: 2,
        hargaJual: 5000,
        stokBerjalan: 40,
        stokMinimum: 10,
        satuan: 'Gelas',
        aktif: true,
      },
    ] as unknown as MenuItem[])

    vi.spyOn(stokApi, 'getRiwayatStok').mockResolvedValueOnce({
      items: [
        {
          id: 201,
          menuId: 1,
          menuNama: 'Nasi Goreng Spesial',
          arah: 'MASUK',
          jenis: 'BARANG_MASUK',
          qty: 20,
          stokSetelah: 20,
          referensiId: 'BM-ALL-001',
          dapatDibalik: false,
          waktu: '2026-11-12T07:00:00+07:00',
        },
        {
          id: 202,
          menuId: 2,
          menuNama: 'Es Teh Manis',
          arah: 'KELUAR',
          jenis: 'PENJUALAN',
          qty: 5,
          stokSetelah: 40,
          referensiId: 'TRX-ALL-002',
          dapatDibalik: false,
          waktu: '2026-11-12T08:00:00+07:00',
        },
      ],
      total: 2,
      halaman: 0,
      ukuran: 200,
      totalHalaman: 1,
    })

    const eksporSpy = vi
      .spyOn(laporanApi, 'eksporExcel')
      .mockResolvedValueOnce('laporan-mutasi-stok.xlsx')

    const screen = await render(<KartuStokPage />)
    await expect.element(screen.getByText('BM-ALL-001')).toBeInTheDocument()

    const exportBtn = screen.getByTestId('btn-kartu-stok-export')
    await userEvent.click(exportBtn)

    const excelOption = page.getByTestId('btn-export-excel-option')
    const pdfOption = page.getByTestId('btn-export-pdf-option')
    await expect.element(excelOption).toBeInTheDocument()
    await expect.element(pdfOption).toBeInTheDocument()

    await userEvent.click(excelOption)

    expect(eksporSpy).toHaveBeenCalledTimes(1)
    expect(eksporSpy).toHaveBeenCalledWith({ jenis: 'MUTASI_STOK' })

    const logs = getStokAuditLogs()
    expect(logs).toHaveLength(1)
    expect(logs[0]?.action).toBe('STOK_EXPORT_EXCEL')
    expect(logs[0]?.menuId).toBeUndefined()
    expect(logs[0]?.detail).toMatchObject({
      totalBaris: 2,
      cakupan: 'Seluruh Menu Kantin',
      menuId: null,
    })
  })

  it('memanggil eksporExcel jenis KARTU_STOK beserta menuId dan mencatat audit STOK_EXPORT_EXCEL saat satu menu dipilih (Issue #296)', async () => {
    mockSearchParams = { menuId: '1' }

    vi.spyOn(katalogApi, 'getMenuList').mockResolvedValueOnce([
      {
        id: 1,
        nama: 'Nasi Goreng Spesial',
        kategoriId: 1,
        hargaJual: 15000,
        stokBerjalan: 15,
        stokMinimum: 5,
        satuan: 'Porsi',
        aktif: true,
      },
    ] as unknown as MenuItem[])

    vi.spyOn(laporanApi, 'getKartuStok').mockResolvedValueOnce({
      menuId: 1,
      namaMenu: 'Nasi Goreng Spesial',
      satuan: 'Porsi',
      stokSekarang: 15,
      mutasi: [
        {
          id: 101,
          arah: 'MASUK',
          jenis: 'BARANG_MASUK',
          qty: 50,
          stokSetelah: 50,
          referensiId: 'BM-MENU1-001',
          waktu: '2026-11-12T07:00:00+07:00',
        },
      ],
    })

    const eksporSpy = vi
      .spyOn(laporanApi, 'eksporExcel')
      .mockResolvedValueOnce('kartu-stok-nasi-goreng-spesial.xlsx')

    const screen = await render(<KartuStokPage />)
    await expect.element(screen.getByText('BM-MENU1-001')).toBeInTheDocument()

    await userEvent.click(screen.getByTestId('btn-kartu-stok-export'))
    await userEvent.click(page.getByTestId('btn-export-excel-option'))

    expect(eksporSpy).toHaveBeenCalledTimes(1)
    expect(eksporSpy).toHaveBeenCalledWith({
      jenis: 'KARTU_STOK',
      menuId: 1,
    })

    const logs = getStokAuditLogs()
    expect(logs).toHaveLength(1)
    expect(logs[0]?.action).toBe('STOK_EXPORT_EXCEL')
    expect(logs[0]?.menuId).toBe(1)
  })
})
