import '@/styles/index.css'
import type { ReactNode } from 'react'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page, userEvent } from 'vitest/browser'
import { useAuthStore } from '@/stores/auth-store'
import { beepAudioEngine } from '@/hooks/use-beep-audio'
import type { MenuItem } from '@/features/katalog/types'
import { katalogApi } from '@/features/katalog/api/katalog-api'
import { stokApi } from '../api/stok-api'
import { MutasiStokBatchModal } from '../components/mutasi-stok-batch-modal'
import { InventarisPage } from '../inventaris-page'

const mockNavigate = vi.hoisted(() => vi.fn())

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    children,
    to,
    search,
    ...props
  }: {
    children: ReactNode
    to: string
    search?: Record<string, string | number | undefined>
  }) => {
    const params = search
      ? new URLSearchParams(
          Object.entries(search)
            .filter(([, val]) => val !== undefined)
            .map(([k, val]) => [k, String(val)])
        ).toString()
      : ''
    const href = params ? `${to}?${params}` : to
    return (
      <a href={href} {...props}>
        {children}
      </a>
    )
  },
  useNavigate: () => mockNavigate,
}))

vi.mock('@/components/layout/header', () => ({
  Header: ({ children }: { children: ReactNode }) => <header>{children}</header>,
}))

vi.mock('@/components/layout/main', () => ({
  Main: ({ children }: { children: ReactNode }) => <main>{children}</main>,
}))

vi.mock('@/components/layout/header-actions', () => ({
  HeaderBreadcrumb: ({ title }: { title: string }) => <div>{title}</div>,
  HeaderActions: () => <div>Actions</div>,
}))

const sampleMenus: MenuItem[] = [
  {
    id: 11,
    kategoriId: 1,
    nama: 'Air Mineral 600ml',
    kodeBarcode: '8991002003004',
    hargaJual: 4000,
    satuan: 'BOTOL',
    stokMinimum: 5,
    stokBerjalan: 12,
    aktif: true,
  },
  {
    id: 12,
    kategoriId: 1,
    nama: 'Roti Nonaktif',
    kodeBarcode: '8990001119999',
    hargaJual: 6000,
    satuan: 'PCS',
    stokMinimum: 2,
    stokBerjalan: 3,
    aktif: false,
  },
]

describe('MutasiStokBatchModal & Inventaris Barcode Scan (Issue #231)', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    mockNavigate.mockReset()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('menambah barang & qty ke daftar batch barang masuk lewat scan barcode + Enter lalu memanggil catatBarangMasukBatch', async () => {
    const batchSpy = vi.spyOn(stokApi, 'catatBarangMasukBatch').mockResolvedValue([])
    const successSpy = vi.spyOn(beepAudioEngine, 'playSuccess').mockImplementation(() => {})
    const errorSpy = vi.spyOn(beepAudioEngine, 'playError').mockImplementation(() => {})
    const onSuccess = vi.fn()

    await render(
      <MutasiStokBatchModal
        open
        onOpenChange={() => {}}
        menus={sampleMenus}
        onSuccess={onSuccess}
      />
    )

    const scanInput = page.getByTestId('input-batch-barcode-scan')

    // Scan barcode valid pertama
    await userEvent.fill(scanInput, '8991002003004')
    await userEvent.keyboard('{Enter}')
    await expect
      .element(page.getByText('Air Mineral 600ml', { exact: true }))
      .toBeInTheDocument()
    expect(successSpy).toHaveBeenCalledTimes(1)

    // Scan ulang barcode yang sama -> qty naik jadi 2
    await userEvent.fill(scanInput, '8991002003004')
    await userEvent.keyboard('{Enter}')
    expect(
      (page.getByLabelText('Qty Air Mineral 600ml').element() as HTMLInputElement).value
    ).toBe('2')

    // Ubah harga beli satuan
    await userEvent.fill(page.getByLabelText('Harga beli Air Mineral 600ml'), '2500')

    // Scan barcode nonaktif & tidak dikenal -> ditolak & playError dipanggil
    await userEvent.fill(scanInput, '8990001119999')
    await userEvent.keyboard('{Enter}')
    await userEvent.fill(scanInput, '00000000')
    await userEvent.keyboard('{Enter}')
    expect(errorSpy).toHaveBeenCalledTimes(2)

    await userEvent.click(page.getByTestId('btn-batch-submit'))

    await vi.waitFor(() => {
      expect(batchSpy).toHaveBeenCalledTimes(1)
    })
    expect(batchSpy).toHaveBeenCalledWith(
      [{ menuId: 11, qty: 2, hargaBeliPerUnit: 2500 }],
      expect.stringMatching(/^BM-/)
    )
    expect(onSuccess).toHaveBeenCalledTimes(1)
  })

  it('mendukung mode Stok Opname batch dengan payload sesuaikanOpnameBatch', async () => {
    const opnameBatchSpy = vi.spyOn(stokApi, 'sesuaikanOpnameBatch').mockResolvedValue({
      referensiId: 'OPN-TEST',
      jumlahBerubah: 1,
      jumlahTanpaSelisih: 0,
      items: [],
    })
    vi.spyOn(beepAudioEngine, 'playSuccess').mockImplementation(() => {})

    await render(
      <MutasiStokBatchModal open onOpenChange={() => {}} menus={sampleMenus} />
    )

    await userEvent.click(page.getByRole('button', { name: 'Stok Opname' }))
    const scanInput = page.getByTestId('input-batch-barcode-scan')
    await userEvent.fill(scanInput, '8991002003004')
    await userEvent.keyboard('{Enter}')

    await userEvent.fill(page.getByLabelText('Qty fisik Air Mineral 600ml'), '20')
    await userEvent.fill(
      page.getByLabelText('Alasan Air Mineral 600ml'),
      'Cek fisik pagi hari'
    )

    await userEvent.click(page.getByTestId('btn-batch-submit'))

    await vi.waitFor(() => {
      expect(opnameBatchSpy).toHaveBeenCalledTimes(1)
    })
    expect(opnameBatchSpy).toHaveBeenCalledWith({
      referensiId: expect.stringMatching(/^OPN-/),
      items: [
        {
          menuId: 11,
          qtyFisik: 20,
          alasan: 'Cek fisik pagi hari',
          rusak: false,
        },
      ],
    })
  })

  it('InventarisPage menampilkan tombol Mutasi Stok Batch & navigasi Enter barcode hanya untuk pengelola', async () => {
    useAuthStore.getState().auth.setUser({
      userId: 1,
      nama: 'Pengelola Kantin',
      email: 'pengelola@kantin.id',
      sekolahId: 1,
      sekolahNama: 'SMA 1',
      roles: ['pengelola'],
      currentRole: 'pengelola',
    })

    vi.spyOn(stokApi, 'getInventaris').mockResolvedValue([
      {
        menuId: 11,
        nama: 'Air Mineral 600ml',
        namaMenu: 'Air Mineral 600ml',
        kodeBarcode: '8991002003004',
        kategoriId: 1,
        stok: 12,
        stokBerjalan: 12,
        stokMinimum: 5,
        menipis: false,
        hpp: 2500,
        nilaiPersediaan: 30000,
      },
    ])
    vi.spyOn(katalogApi, 'getKategoriList').mockResolvedValue([{ id: 1, nama: 'Minuman' }])
    vi.spyOn(katalogApi, 'getMenuList').mockResolvedValue(sampleMenus)
    vi.spyOn(beepAudioEngine, 'playSuccess').mockImplementation(() => {})

    const screen = await render(<InventarisPage />)
    await expect
      .element(screen.getByTestId('btn-inventaris-batch-scan'))
      .toBeInTheDocument()

    const searchInput = screen.getByPlaceholder('Cari nama menu / scan barcode...')
    await userEvent.fill(searchInput, '8991002003004')
    await userEvent.keyboard('{Enter}')

    expect(mockNavigate).toHaveBeenCalledWith({
      to: '/menu',
      search: { editMenuId: 11, aksi: 'MASUK' },
    })

    // Peran bendahara tidak boleh melihat tombol Mutasi Stok Batch maupun kolom Aksi / Restock
    useAuthStore.getState().auth.setUser({
      userId: 2,
      nama: 'Bendahara',
      email: 'bendahara@kantin.id',
      sekolahId: 1,
      sekolahNama: 'SMA 1',
      roles: ['bendahara'],
      currentRole: 'bendahara',
    })
    await expect
      .element(screen.getByTestId('btn-inventaris-batch-scan'))
      .not.toBeInTheDocument()
    await expect
      .element(screen.getByRole('link', { name: /Restock/i }))
      .not.toBeInTheDocument()
    expect(
      Array.from(screen.container.querySelectorAll('th')).map((el) =>
        el.textContent?.trim()
      )
    ).not.toContain('Aksi')
  })

  it('InventarisPage menampilkan tombol Restock untuk pengelola dan menyembunyikan kolom Aksi secara read-only untuk bendahara (Issue #276)', async () => {
    await page.viewport(1280, 800)
    vi.spyOn(stokApi, 'getInventaris').mockResolvedValue([
      {
        menuId: 11,
        nama: 'Air Mineral 600ml',
        namaMenu: 'Air Mineral 600ml',
        kodeBarcode: '8991002003004',
        kategoriId: 1,
        stok: 12,
        stokBerjalan: 12,
        stokMinimum: 5,
        menipis: false,
        hpp: 2500,
        nilaiPersediaan: 30000,
      },
    ])
    vi.spyOn(katalogApi, 'getKategoriList').mockResolvedValue([{ id: 1, nama: 'Minuman' }])
    vi.spyOn(katalogApi, 'getMenuList').mockResolvedValue(sampleMenus)

    // 1. Render sebagai Bendahara -> read-only, tombol Restock & kolom Aksi tersembunyi, data stok & ekspor tetap tampil
    useAuthStore.getState().auth.setUser({
      userId: 2,
      nama: 'Bendahara',
      email: 'bendahara@kantin.id',
      sekolahId: 1,
      sekolahNama: 'SMA 1',
      roles: ['bendahara'],
      currentRole: 'bendahara',
    })

    const screen = await render(<InventarisPage />)
    await expect.element(screen.getByText('Air Mineral 600ml')).toBeInTheDocument()
    await expect.element(screen.getByTestId('btn-inventaris-export')).toBeInTheDocument()
    await expect
      .element(screen.getByRole('link', { name: /Restock/i }))
      .not.toBeInTheDocument()
    const headersBendahara = Array.from(screen.container.querySelectorAll('th')).map(
      (el) => el.textContent?.trim()
    )
    expect(headersBendahara).toHaveLength(8)
    expect(headersBendahara).not.toContain('Aksi')

    // 2. Beralih ke Pengelola -> kolom Aksi dan tombol Restock mengarah ke /menu?editMenuId=11&aksi=MASUK tampil
    useAuthStore.getState().auth.setUser({
      userId: 1,
      nama: 'Pengelola Kantin',
      email: 'pengelola@kantin.id',
      sekolahId: 1,
      sekolahNama: 'SMA 1',
      roles: ['pengelola'],
      currentRole: 'pengelola',
    })

    const restockLink = screen.getByRole('link', { name: /Restock/i })
    await expect.element(restockLink).toBeInTheDocument()
    await expect
      .element(restockLink)
      .toHaveAttribute('href', '/menu?editMenuId=11&aksi=MASUK')
    const headersPengelola = Array.from(screen.container.querySelectorAll('th')).map(
      (el) => el.textContent?.trim()
    )
    expect(headersPengelola).toHaveLength(9)
    expect(headersPengelola).toContain('Aksi')
  })

  it('membatasi tinggi dropdown pilih menu manual maksimal 5 item dan bisa di-scroll (Issue #232)', async () => {
    const manyMenus: MenuItem[] = Array.from({ length: 8 }, (_, idx) => ({
      id: idx + 1,
      kategoriId: 1,
      nama: `Menu Batch ${idx + 1}`,
      kodeBarcode: `89900000000${idx + 1}`,
      hargaJual: 5000,
      satuan: 'PCS',
      stokMinimum: 2,
      stokBerjalan: 10 + idx,
      aktif: true,
    }))

    await render(
      <MutasiStokBatchModal
        open
        onOpenChange={() => {}}
        menus={manyMenus}
        onSuccess={() => {}}
      />
    )

    const trigger = page.getByLabelText('Pilih Menu Manual')
    await userEvent.click(trigger)

    const listbox = page.getByRole('listbox')
    await expect.element(listbox).toBeInTheDocument()

    const listboxEl = listbox.element() as HTMLElement
    expect(listboxEl.className).toContain('max-h-[180px]')
    expect(listboxEl.className).toContain('overflow-y-auto')
    await expect
      .element(page.getByRole('option', { name: /Menu Batch 8/i }))
      .toBeInTheDocument()
  })

  it('tidak menyebabkan modal MutasiStokBatchModal meluber atau bisa digeser horizontal di desktop maupun mobile', async () => {
    vi.spyOn(beepAudioEngine, 'playSuccess').mockImplementation(() => {})
    const longMenus: MenuItem[] = [
      {
        id: 99,
        kategoriId: 1,
        nama: 'Roti Cokelat Keju Spesial Kemasan Jumbo Ekonomis Sekolah Skoolia',
        kodeBarcode: '8991002003999',
        hargaJual: 12000,
        satuan: 'BUNGKUS',
        stokMinimum: 5,
        stokBerjalan: 25,
        aktif: true,
      },
    ]

    try {
      await page.viewport(1280, 800)
      await render(
        <MutasiStokBatchModal
          open
          onOpenChange={() => {}}
          menus={longMenus}
          onSuccess={() => {}}
        />
      )

      const scanInput = page.getByTestId('input-batch-barcode-scan')
      await userEvent.fill(scanInput, '8991002003999')
      await userEvent.keyboard('{Enter}')
      await expect
        .element(page.getByText(/Roti Cokelat Keju Spesial/i).first())
        .toBeInTheDocument()

      const dialogEl = page.getByRole('dialog').element() as HTMLElement
      expect(window.getComputedStyle(dialogEl).overflowX).toBe('hidden')
      expect(dialogEl.clientWidth).toBeGreaterThan(600)
      expect(dialogEl.scrollWidth).toBeLessThanOrEqual(dialogEl.clientWidth)

      const tableContainer = dialogEl.querySelector(
        '[data-slot="table-container"]'
      ) as HTMLElement | null
      expect(tableContainer).not.toBeNull()
      expect(tableContainer!.scrollWidth).toBeLessThanOrEqual(tableContainer!.clientWidth)

      await page.viewport(390, 844)
      await expect.element(page.getByRole('dialog')).toBeVisible()
      expect(dialogEl.scrollWidth).toBeLessThanOrEqual(dialogEl.clientWidth)

      await userEvent.click(page.getByRole('button', { name: 'Stok Opname' }))
      expect(dialogEl.scrollWidth).toBeLessThanOrEqual(dialogEl.clientWidth)
    } finally {
      await page.viewport(1280, 800)
    }
  })

  it('tombol mode Stok Opname memakai token tema primary pada light dan dark mode (Issue #322)', async () => {
    try {
      document.documentElement.classList.remove('dark')
      await render(
        <MutasiStokBatchModal
          open
          onOpenChange={() => {}}
          menus={sampleMenus}
          onSuccess={() => {}}
        />
      )

      const opnameBtn = page.getByRole('button', { name: 'Stok Opname' })
      await userEvent.click(opnameBtn)
      const opnameEl = opnameBtn.element() as HTMLElement

      expect(opnameEl.className).not.toContain('bg-blue-600')
      expect(opnameEl.className).toContain('bg-primary')

      await expect.poll(() => window.getComputedStyle(opnameEl).backgroundColor).toBe('rgb(1, 35, 156)')

      document.documentElement.classList.add('dark')
      await expect.poll(() => window.getComputedStyle(opnameEl).backgroundColor).toBe('rgb(46, 149, 255)')
    } finally {
      document.documentElement.classList.remove('dark')
    }
  })

  it('mencegah double-submit mutasi batch saat request pending dan menolak qty RUSAK melebihi stok berjalan', async () => {
    let resolveBatch: (val: never[]) => void = () => {}
    const pendingBatch = new Promise<never[]>((resolve) => {
      resolveBatch = resolve
    })
    const batchSpy = vi.spyOn(stokApi, 'catatBarangMasukBatch').mockReturnValue(pendingBatch)
    const opnameSpy = vi.spyOn(stokApi, 'sesuaikanOpnameBatch').mockResolvedValue({
      referensiId: 'RSK-TEST',
      jumlahBerubah: 0,
      jumlahTanpaSelisih: 0,
      items: [],
    })
    vi.spyOn(beepAudioEngine, 'playSuccess').mockImplementation(() => {})

    await render(
      <MutasiStokBatchModal
        open
        onOpenChange={() => {}}
        menus={sampleMenus}
        onSuccess={() => {}}
      />
    )

    const scanInput = page.getByTestId('input-batch-barcode-scan')
    await userEvent.fill(scanInput, '8991002003004')
    await userEvent.keyboard('{Enter}')
    await expect.element(page.getByText('Air Mineral 600ml', { exact: true })).toBeInTheDocument()

    // Uji batas RUSAK > stokBerjalan (12) terlebih dahulu
    await userEvent.click(page.getByRole('button', { name: 'Barang Rusak' }))
    await userEvent.fill(page.getByLabelText('Qty Air Mineral 600ml'), '15')
    await userEvent.click(page.getByTestId('btn-batch-submit'))
    expect(opnameSpy).not.toHaveBeenCalled()

    // Kembali ke mode Barang Masuk untuk uji lock double-submit
    await userEvent.click(page.getByRole('button', { name: 'Barang Masuk' }))
    const submitBtn = page.getByTestId('btn-batch-submit')
    const formEl = (submitBtn.element() as HTMLElement).closest('form')
    await userEvent.click(submitBtn)
    formEl?.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }))

    await vi.waitFor(() => {
      expect(batchSpy).toHaveBeenCalledTimes(1)
    })

    resolveBatch([])
  })

  it('menghapus item yang sudah berhasil dari daftar batch saat item berikutnya gagal di mode MASUK', async () => {
    const onSuccess = vi.fn()
    const twoActiveMenus: MenuItem[] = [
      sampleMenus[0],
      {
        ...sampleMenus[1],
        id: 13,
        nama: 'Roti Cokelat',
        kodeBarcode: '8992003004005',
        aktif: true,
      },
    ]
    vi.spyOn(beepAudioEngine, 'playSuccess').mockImplementation(() => {})
    vi.spyOn(stokApi, 'catatBarangMasukBatch').mockImplementation(
      async (items) => {
        const err = new Error('Server error pada item kedua') as Error & {
          succeededMenuIds?: number[]
        }
        err.succeededMenuIds = [items[0].menuId]
        throw err
      }
    )

    await render(
      <MutasiStokBatchModal
        open
        onOpenChange={() => {}}
        menus={twoActiveMenus}
        onSuccess={onSuccess}
      />
    )

    const scanInput = page.getByTestId('input-batch-barcode-scan')
    await userEvent.fill(scanInput, '8991002003004')
    await userEvent.keyboard('{Enter}')
    await userEvent.fill(scanInput, '8992003004005')
    await userEvent.keyboard('{Enter}')

    await expect.element(page.getByText('Air Mineral 600ml', { exact: true })).toBeInTheDocument()
    await expect.element(page.getByText('Roti Cokelat', { exact: true })).toBeInTheDocument()

    await userEvent.click(page.getByTestId('btn-batch-submit'))

    await vi.waitFor(() => {
      expect(onSuccess).toHaveBeenCalledTimes(1)
    })

    // Item pertama sudah tersimpan & dikeluarkan; item kedua tetap ada untuk diulang
    await expect.element(page.getByText('Air Mineral 600ml', { exact: true })).not.toBeInTheDocument()
    await expect.element(page.getByText('Roti Cokelat', { exact: true })).toBeInTheDocument()
  })
})
