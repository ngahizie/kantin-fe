import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { DashboardPage } from '../dashboard-page'
import { getLast7Days, getStatusBadgeClass, isSameWibDate } from '../dashboard-utils'
import { laporanApi } from '@/features/laporan/api/laporan-api'
import { katalogApi } from '@/features/katalog/api/katalog-api'
import { pengaturanApi } from '@/features/pengaturan/api/pengaturan-api'
import apiClient from '@/lib/api-client'
import { formatDateIso } from '@/lib/formatters'

let mockRole = 'pengelola'

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, ...props }: { children?: React.ReactNode; to?: string }) => (
    <a href={to} {...props}>{children}</a>
  ),
}))

vi.mock('@/stores/use-role-store', () => ({
  useRoleStore: () => ({
    currentRole: mockRole,
    schoolName: 'SMP Test',
    canteenName: 'Kantin Test',
  }),
}))

vi.mock('@/stores/auth-store', () => ({
  useAuthStore: () => ({
    auth: {
      user: {
        userId: '1',
        nama: 'User Test',
        email: 'user@test.com',
        currentRole: mockRole,
        roles: ['PETUGAS'],
      },
    },
  }),
}))

vi.mock('@/components/layout/backoffice-header', () => ({
  BackofficeHeader: () => <div data-testid='backoffice-header'>Header</div>,
}))

vi.mock('@/features/laporan/api/laporan-api', () => ({
  laporanApi: {
    getPenjualan: vi.fn().mockResolvedValue({
      penjualanBersih: 1500000,
      penjualanBruto: 1500000,
      jumlahTransaksi: 25,
    }),
    getRekonsiliasi: vi.fn().mockResolvedValue({
      seimbang: true,
      selisih: 0,
      saldoMengendap: 500000,
      penjualanBersih: 1500000,
    }),
    getPenjualanPerKategori: vi.fn().mockResolvedValue([]),
    getRiwayatTransaksiKeseluruhan: vi.fn().mockResolvedValue([]),
    getSaldoMengendap: vi.fn().mockResolvedValue({
      totalSaldo: 500000,
      jumlahSiswa: 20,
    }),
    getPembatalan: vi.fn().mockResolvedValue([]),
  },
}))

vi.mock('@/features/katalog/api/katalog-api', () => ({
  katalogApi: {
    getMenuList: vi.fn().mockResolvedValue([]),
    getKategoriList: vi.fn().mockResolvedValue([]),
  },
}))

vi.mock('@/features/pengaturan/api/pengaturan-api', () => ({
  pengaturanApi: {
    getTitikKasirList: vi.fn().mockResolvedValue([
      { id: 1, sekolahId: 1, nama: 'Kasir Kantin Utama', kode: 'POS-01', aktif: true, createdAt: '', updatedAt: '' },
    ]),
  },
}))

vi.mock('recharts', () => ({
  ResponsiveContainer: ({ children }: { children?: React.ReactNode }) => (
    <div data-testid='responsive-container'>{children}</div>
  ),
  BarChart: ({ children }: { children?: React.ReactNode }) => (
    <div data-testid='bar-chart'>{children}</div>
  ),
  Bar: () => null,
  XAxis: () => null,
  YAxis: () => null,
  CartesianGrid: () => null,
  Tooltip: () => null,
}))

describe('DashboardPage Role-Based Data Fetching & UI Proteksi', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('tidak memanggil getRekonsiliasi dan tidak menampilkan card rekonsiliasi kas untuk peran pengelola', async () => {
    mockRole = 'pengelola'
    const screen = await render(<DashboardPage />)

    // Pastikan getPenjualan terpanggil
    expect(laporanApi.getPenjualan).toHaveBeenCalled()
    // Pastikan getRekonsiliasi TIDAK terpanggil untuk peran pengelola
    expect(laporanApi.getRekonsiliasi).not.toHaveBeenCalled()

    // Memverifikasi card kecocokan uang tidak ditampilkan untuk pengelola
    await expect.element(screen.getByText('Status Kecocokan Uang')).not.toBeInTheDocument()
    await expect.element(screen.getByText('Akses Terbatas')).not.toBeInTheDocument()
  })

  it('memanggil getRekonsiliasi dan menampilkan saldo siswa serta status cocok untuk peran bendahara', async () => {
    mockRole = 'bendahara'
    const screen = await render(<DashboardPage />)

    // Pastikan getRekonsiliasi terpanggil untuk peran bendahara
    expect(laporanApi.getRekonsiliasi).toHaveBeenCalled()

    // Memverifikasi card kecocokan uang menampilkan nominal saldo siswa dan status cocok dalam satu baris
    await expect.element(screen.getByText(/Rp\s*500\.000/).first()).toBeInTheDocument()
    const cocokLabel = screen.getByText('Cocok', { exact: true }).first()
    await expect.element(cocokLabel).toBeInTheDocument()
    await expect.element(screen.getByText(/• Selisih Rp\s*0/).first()).toBeInTheDocument()

    const statusRow = (await cocokLabel.element()).parentElement
    expect(statusRow?.className).toContain('flex')
    expect(statusRow?.className).toContain('flex-wrap')
  })

  it('tidak menampilkan Rp 0 atau Cocok palsu saat getRekonsiliasi gagal dimuat', async () => {
    mockRole = 'bendahara'
    vi.mocked(laporanApi.getRekonsiliasi).mockRejectedValueOnce(new Error('Network error'))
    const screen = await render(<DashboardPage />)

    await expect.element(screen.getByText('Belum dimuat')).toBeInTheDocument()
    await expect.element(screen.getByText('Cocok', { exact: true })).not.toBeInTheDocument()
  })

  it('menampilkan status Tidak Cocok saat saldo rekonsiliasi tidak seimbang (Issue #277)', async () => {
    mockRole = 'bendahara'
    vi.mocked(laporanApi.getRekonsiliasi).mockResolvedValueOnce({
      seimbang: false,
      selisih: 25000,
      saldoMengendap: 500000,
      penjualanBersih: 1500000,
    } as never)

    const screen = await render(<DashboardPage />)

    await expect
      .element(screen.getByText('Tidak Cocok', { exact: true }).first())
      .toBeInTheDocument()
    await expect
      .element(screen.getByText('Ada Selisih'))
      .not.toBeInTheDocument()
  })

  it('menampilkan item menu riil dan pembeda siswa dari transaksi-keseluruhan tanpa kategori dummy untuk kepsek', async () => {
    mockRole = 'kepsek'
    const screen = await render(<DashboardPage />)

    await expect.element(screen.getByText('Makanan')).not.toBeInTheDocument()

    mockRole = 'pengelola'
    vi.mocked(laporanApi.getRiwayatTransaksiKeseluruhan).mockResolvedValueOnce([
      {
        id: '990008',
        waktu: '2026-11-10T13:44:00+07:00',
        jenis: 'BELANJA',
        arah: 'DEBIT',
        nominal: 28000,
        saldoSetelah: 464000,
        titikKasir: 'Kasir Kantin Utama',
        petugas: '-',
        referensiId: '960008',
        keterangan: '',
        items: [{ nama: 'Nasi Goreng', qty: 2, harga: 12000, subtotal: 24000 }],
        siswaId: 204,
        siswaNama: 'Siswa #204',
        siswaNis: '204',
        siswaKelas: '-',
      },
    ])
    const pengelolaScreen = await render(<DashboardPage />)
    await expect.element(pengelolaScreen.getByText('2x Nasi Goreng')).toBeInTheDocument()
    await expect.element(pengelolaScreen.getByText('Siswa #204')).toBeInTheDocument()
  })

  it('menghapus efek hover pada baris tabel stok menipis dan aktivitas transaksi kasir terakhir', async () => {
    mockRole = 'pengelola'
    vi.mocked(katalogApi.getMenuList).mockResolvedValueOnce([
      {
        id: 11,
        kategoriId: 1,
        nama: 'Teh Botol Dingin',
        hargaJual: 5000,
        satuan: 'BOTOL',
        stokMinimum: 5,
        stokBerjalan: 2,
        aktif: true,
      },
    ])
    vi.mocked(laporanApi.getRiwayatTransaksiKeseluruhan).mockResolvedValueOnce([
      {
        id: '990009',
        waktu: '2026-11-10T13:45:00+07:00',
        jenis: 'BELANJA',
        arah: 'DEBIT',
        nominal: 15000,
        saldoSetelah: 85000,
        titikKasir: 'Kasir Kantin Utama',
        petugas: '-',
        referensiId: '960009',
        keterangan: '',
        items: [{ nama: 'Mie Goreng Spesial', qty: 1, harga: 15000, subtotal: 15000 }],
        siswaId: 205,
        siswaNama: 'Siswa #205',
        siswaNis: '205',
        siswaKelas: '-',
      },
    ])

    const screen = await render(<DashboardPage />)
    await expect.element(screen.getByText('Teh Botol Dingin')).toBeInTheDocument()
    await expect.element(screen.getByText('Mie Goreng Spesial')).toBeInTheDocument()

    const tables = screen.container.querySelectorAll('table')
    expect(tables).toHaveLength(2)

    tables.forEach((table) => {
      const headerRow = table.querySelector('thead tr')
      const bodyRow = table.querySelector('tbody tr')

      expect(headerRow?.className).toContain('hover:bg-muted/40')
      expect(headerRow?.className).not.toContain('hover:bg-muted/50')
      expect(bodyRow?.className).toContain('hover:bg-transparent')
      expect(bodyRow?.className).not.toContain('hover:bg-muted/30')
      expect(bodyRow?.className).not.toContain('hover:bg-muted/50')
    })

    const emptyScreen = await render(<DashboardPage />)
    await expect
      .element(emptyScreen.getByText('Semua stok menu dalam kondisi aman di atas batas minimum.'))
      .toBeInTheDocument()
    await expect
      .element(emptyScreen.getByText('Belum ada aktivitas transaksi kasir hari ini.'))
      .toBeInTheDocument()

    const emptyTables = emptyScreen.container.querySelectorAll('table')
    expect(emptyTables).toHaveLength(2)
    emptyTables.forEach((table) => {
      const emptyRow = table.querySelector('tbody tr')
      expect(emptyRow?.className).toContain('hover:bg-transparent')
      expect(emptyRow?.className).not.toContain('hover:bg-muted/50')
    })
  })

  it('menampilkan status Refund (bukan VOID) untuk transaksi kasir yang dibatalkan', async () => {
    mockRole = 'pengelola'
    vi.mocked(laporanApi.getRiwayatTransaksiKeseluruhan).mockResolvedValueOnce([
      {
        id: '990010',
        waktu: '2026-11-10T13:50:00+07:00',
        jenis: 'VOID',
        arah: 'KREDIT',
        nominal: 12000,
        saldoSetelah: 97000,
        titikKasir: 'Kasir Kantin Utama',
        petugas: '-',
        referensiId: '960010',
        keterangan: '',
        items: [{ nama: 'Es Teh Manis', qty: 2, harga: 6000, subtotal: 12000 }],
        siswaId: 206,
        siswaNama: 'Siswa #206',
        siswaNis: '206',
        siswaKelas: '-',
      },
    ])

    const screen = await render(<DashboardPage />)
    const refundBadge = screen.getByText('Refund', { exact: true })
    await expect.element(refundBadge).toBeInTheDocument()
    await expect.element(refundBadge).toHaveClass('text-rose-700')
    await expect.element(screen.getByText('VOID', { exact: true })).not.toBeInTheDocument()
  })

  it('memformat jenis transaksi mentah (TOPUP_TUNAI -> Top-up Tunai) pada tabel dashboard bendahara', async () => {
    mockRole = 'bendahara'
    vi.mocked(laporanApi.getRiwayatTransaksiKeseluruhan).mockResolvedValueOnce([
      {
        id: '990011',
        waktu: '2026-11-10T13:55:00+07:00',
        jenis: 'TOPUP_TUNAI',
        arah: 'KREDIT',
        nominal: 50000,
        saldoSetelah: 100000,
        titikKasir: 'TU Sekolah',
        petugas: 'Staf TU',
        referensiId: 'TOP-001',
        keterangan: 'Topup Tunai',
        items: [],
        siswaId: 207,
        siswaNama: 'Ahmad',
        siswaNis: '207',
        siswaKelas: '8A',
      },
    ])

    const screen = await render(<DashboardPage />)
    await expect.element(screen.getByText('Top-up Tunai', { exact: true })).toBeInTheDocument()
    await expect.element(screen.getByText('TOPUP_TUNAI', { exact: true })).not.toBeInTheDocument()
  })

  it('menyembunyikan metrik Stok Menipis dan menampilkan Status Titik Kasir untuk peran admin (PRD §9.5)', async () => {
    mockRole = 'admin'
    const screen = await render(<DashboardPage />)

    expect(katalogApi.getMenuList).not.toHaveBeenCalled()
    expect(pengaturanApi.getTitikKasirList).toHaveBeenCalled()

    await expect.element(screen.getByText('Titik Kasir Aktif')).toBeInTheDocument()
    await expect.element(screen.getByText('Status Titik Kasir', { exact: true })).toBeInTheDocument()
    await expect.element(screen.getByText('Kasir Kantin Utama')).toBeInTheDocument()
    await expect.element(screen.getByText('Peringatan Stok Barang')).not.toBeInTheDocument()
    await expect.element(screen.getByText('Stok Menipis')).not.toBeInTheDocument()
  })

  it('menampilkan fallback fail-closed (Akses Tidak Dikenal) untuk peran yang tidak sah', async () => {
    mockRole = 'unknown_role'
    const screen = await render(<DashboardPage />)

    await expect.element(screen.getByTestId('unauthorized-role-fallback')).toBeInTheDocument()
    await expect.element(screen.getByText('Akses Tidak Dikenal')).toBeInTheDocument()
    await expect.element(screen.getByText('Peran akun Anda tidak memiliki izin untuk melihat dashboard ini.')).toBeInTheDocument()
    await expect.element(screen.getByText('Dashboard Pengelola Kantin')).not.toBeInTheDocument()
  })

  it('Dashboard Bendahara memakai totalTopup/jumlahDisetor BE dan tidak fallback ke todaySales saat Kas Terverifikasi = 0', async () => {
    mockRole = 'bendahara'
    const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValueOnce({
      data: {
        data: [
          {
            petugasId: 2,
            tanggal: formatDateIso(new Date()),
            totalTopup: 200000,
            jumlahDisetor: 0,
            selisih: 200000,
            referensiId: null,
          },
        ],
      },
    })

    const unconfirmedScreen = await render(<DashboardPage />)
    const kasCardEl = await unconfirmedScreen.getByText('Kas Terverifikasi').first().element()
    const kasCard = kasCardEl.closest('a')
    expect(kasCard?.textContent).toContain('Rp')
    expect(kasCard?.textContent).toMatch(/Rp\s*0(?=[^\d]|$)/)
    expect(kasCard?.textContent).not.toContain('1.500.000')
    await unconfirmedScreen.unmount()

    getSpy.mockResolvedValueOnce({
      data: {
        data: [
          {
            petugasId: 2,
            tanggal: formatDateIso(new Date()),
            totalTopup: 350000,
            jumlahDisetor: 325000,
            selisih: 25000,
            referensiId: 'BA-SETORAN-20261208-2',
          },
        ],
      },
    })
    const confirmedScreen = await render(<DashboardPage />)
    const confirmedCard = (await confirmedScreen.getByText('Kas Terverifikasi').first().element()).closest('a')
    expect(confirmedCard?.textContent).toMatch(/Rp\s*325\.000/)

    getSpy.mockRestore()
  })

  it('Dashboard TU membaca RekapSetoranItem BE secara akurat (status dan nominal setoran)', async () => {
    mockRole = 'tu'
    const todayStr = formatDateIso(new Date())
    const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValueOnce({
      data: {
        data: [
          {
            petugasId: 2,
            tanggal: todayStr,
            totalTopup: 200000,
            jumlahDisetor: 200000,
            selisih: 0,
            referensiId: 'BA-SETORAN-20261208-2',
          },
        ],
      },
    })

    const screen = await render(<DashboardPage />)
    const statusCard = (await screen.getByText('Status Setoran Kas TU').first().element()).closest('a')
    expect(statusCard?.textContent).toMatch(/Rp\s*200\.000/)
    expect(statusCard?.textContent).toContain('Terkonfirmasi')
    expect(statusCard?.textContent).not.toContain('Perlu Setor')

    getSpy.mockRestore()
  })

  it('mencocokkan timestamp UTC dini hari (00:00-06:59 WIB) pada dashboard TU & Admin ke hari WIB yang benar', async () => {
    const sevenDays = getLast7Days()
    const todayWib = sevenDays[sevenDays.length - 1].dateStr
    const prevWib = sevenDays[sevenDays.length - 2].dateStr
    // 01:30 WIB pada todayWib == 18:30 UTC pada prevWib
    const earlyMorningWibAsUtc = `${prevWib}T18:30:00Z`
    // 23:45 WIB pada prevWib == 16:45 UTC pada prevWib
    const lateNightPrevWibAsUtc = `${prevWib}T16:45:00Z`

    expect(isSameWibDate(earlyMorningWibAsUtc, todayWib)).toBe(true)
    expect(isSameWibDate(earlyMorningWibAsUtc, prevWib)).toBe(false)
    expect(isSameWibDate(lateNightPrevWibAsUtc, todayWib)).toBe(false)
    expect(isSameWibDate(lateNightPrevWibAsUtc, prevWib)).toBe(true)

    const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue({ data: { data: [] } })
    try {
      mockRole = 'tu'
      vi.mocked(laporanApi.getRiwayatTransaksiKeseluruhan).mockResolvedValueOnce([
        {
          id: '990020',
          waktu: earlyMorningWibAsUtc,
          jenis: 'TOPUP_TUNAI',
          arah: 'KREDIT',
          nominal: 75000,
          saldoSetelah: 125000,
          titikKasir: 'TU Sekolah',
          petugas: 'Staf TU',
          referensiId: 'TOP-WIB-001',
          keterangan: 'Topup dini hari WIB',
          items: [],
          siswaId: 210,
          siswaNama: 'Rafi',
          siswaNis: '210',
          siswaKelas: '9A',
        },
      ])

      const tuScreen = await render(<DashboardPage />)
      const topupCard = (await tuScreen.getByText('Top-Up Tunai Hari Ini').first().element()).closest('a')
      await expect.poll(() => topupCard?.textContent ?? '').toMatch(/Rp\s*75\.000/)
      await tuScreen.unmount()

      mockRole = 'admin'
      vi.mocked(laporanApi.getPembatalan).mockResolvedValueOnce([
        {
          transaksiId: 8801,
          siswaId: 210,
          siswaNama: 'Rafi',
          total: 18000,
          alasanVoid: 'Salah item',
          voidAt: earlyMorningWibAsUtc,
          titikKasirNama: 'Kasir 1',
          waktu: earlyMorningWibAsUtc,
        },
      ])

      const adminScreen = await render(<DashboardPage />)
      const batalCard = (await adminScreen.getByText('Pembatalan Kasir').first().element()).closest('a')
      await expect.poll(() => batalCard?.textContent ?? '').toMatch(/Rp\s*18\.000/)
    } finally {
      getSpy.mockRestore()
    }
  })
})

describe('getStatusBadgeClass color semantics', () => {
  it('memberikan warna hijau untuk status positif', () => {
    expect(getStatusBadgeClass('SUKSES')).toContain('text-emerald-700')
    expect(getStatusBadgeClass('BERHASIL')).toContain('text-emerald-700')
    expect(getStatusBadgeClass('SELESAI')).toContain('text-emerald-700')
    expect(getStatusBadgeClass('DIKONFIRMASI')).toContain('text-emerald-700')
  })

  it('memberikan warna merah untuk status negatif', () => {
    expect(getStatusBadgeClass('REFUND')).toContain('text-rose-700')
    expect(getStatusBadgeClass('VOID')).toContain('text-rose-700')
    expect(getStatusBadgeClass('GAGAL')).toContain('text-rose-700')
    expect(getStatusBadgeClass('DIBATALKAN')).toContain('text-rose-700')
  })

  it('memberikan warna amber untuk status pending/menunggu', () => {
    expect(getStatusBadgeClass('PENDING')).toContain('text-amber-700')
    expect(getStatusBadgeClass('MENUNGGU')).toContain('text-amber-700')
    expect(getStatusBadgeClass('MENUNGGU_KONFIRMASI')).toContain('text-amber-700')
  })
})
