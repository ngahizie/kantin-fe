import { getStoredSaldoOverrides } from '@/features/tu/saldo-storage'
import { formatDateIso } from '@/lib/formatters'
import {
  MOCK_KATEGORI,
  MOCK_KERUGIAN_STOK,
  MOCK_KOREKSI_BENDAHARA,
  MOCK_MENU,
  MOCK_PENGATURAN_KANTIN,
  MOCK_SETORAN_KAS,
  MOCK_SISWA,
  MOCK_SISWA_NONAKTIF,
  MOCK_TITIK_KASIR,
  MOCK_TRANSAKSI_SESI_TUTUP,
  type KartuSiswaMock,
  type KerugianStokMock,
  type MenuItemMock,
  type MutasiKoreksiMock,
  type PengaturanKantinMock,
  type SetoranKasTUMock,
  type SiswaNonaktifMock,
  type TitikKasirMock,
  type TransaksiSesiTutupMock,
} from './mock-data'
import type {
  MockPendingTapEntry,
  MockRecordedTransaction,
  MockResponseData,
  MockRiwayatItem,
  MockSesiKasir,
  MockSesiTrxItem,
  MockState,
} from './mock-types'

export const revokedTokens = new Set<string>()

export function createInitialMockState(): MockState {
  const initialSaldoOverrides = getStoredSaldoOverrides()
  const menuList: MenuItemMock[] = [...MOCK_MENU]
  const kategoriList = [...MOCK_KATEGORI]
  const siswaList: KartuSiswaMock[] = MOCK_SISWA.map((s) => ({
    ...s,
    saldo: initialSaldoOverrides[s.siswa_id] ?? s.saldo,
  }))
  const adminSiswaExtras = new Map<
    number,
    {
      nisn?: string | null
      aktif: boolean
      nomorKartu?: string | null
      hubunganOrangTua?: string | null
    }
  >(
    siswaList.map((s) => [
      s.siswa_id,
      {
        nisn: null,
        aktif: true,
        nomorKartu: s.uid ? `K-${s.nis}` : null,
        hubunganOrangTua: s.parent_name ? 'WALI' : null,
      },
    ])
  )
  const siswaNonaktifList: SiswaNonaktifMock[] = [...MOCK_SISWA_NONAKTIF]
  const setoranKasList: SetoranKasTUMock[] = JSON.parse(
    JSON.stringify(MOCK_SETORAN_KAS)
  )
  const koreksiList: MutasiKoreksiMock[] = JSON.parse(
    JSON.stringify(MOCK_KOREKSI_BENDAHARA)
  )
  const transaksiSesiTutupList: TransaksiSesiTutupMock[] = JSON.parse(
    JSON.stringify(MOCK_TRANSAKSI_SESI_TUTUP)
  )
  const pengaturanKantin: PengaturanKantinMock = { ...MOCK_PENGATURAN_KANTIN }
  const titikKasirList: TitikKasirMock[] = JSON.parse(
    JSON.stringify(MOCK_TITIK_KASIR)
  )
  const kerugianStokList: KerugianStokMock[] = [...MOCK_KERUGIAN_STOK]

  let lastTrxId = Date.now()
  const nextUniqueTrxId = () => {
    const now = Date.now()
    lastTrxId = now > lastTrxId ? now : lastTrxId + 1
    return lastTrxId
  }

  const idempotencyStore = new Map<
    string,
    { status: number; data: MockResponseData }
  >()
  const pendingTapStore = new Map<number, MockPendingTapEntry>()
  const recordedTransactions = new Map<number, MockRecordedTransaction>()

  const mockSesiTransactions: MockSesiTrxItem[] = [
    {
      id: 1001,
      transaksiId: 1001,
      nomorReferensi: 'TRX-20261008-0001',
      waktu: new Date(Date.now() - 150 * 60000).toISOString(),
      pembeliNama: 'Bima Aditya Pratama',
      pembeliKelas: 'XII RPL 1',
      pembeliNis: '20241001',
      pembeliFotoUrl:
        'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=400',
      kartuUid: 'CARD-SISWA-01',
      items: [
        {
          menuId: 1,
          namaMenu: 'Nasi Kuning Komplit',
          qty: 1,
          hargaSatuan: 15000,
          subtotal: 15000,
        },
        {
          menuId: 2,
          namaMenu: 'Es Teh Manis',
          qty: 1,
          hargaSatuan: 4000,
          subtotal: 4000,
        },
      ],
      total: 19000,
      status: 'SUKSES',
    },
    {
      id: 1002,
      transaksiId: 1002,
      nomorReferensi: 'TRX-20261008-0002',
      waktu: new Date(Date.now() - 120 * 60000).toISOString(),
      pembeliNama: 'Siti Nurhaliza',
      pembeliKelas: 'XI MIPA 2',
      pembeliNis: '20241002',
      pembeliFotoUrl:
        'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=400',
      kartuUid: 'CARD-SISWA-02',
      items: [
        {
          menuId: 3,
          namaMenu: 'Roti Bakar Coklat',
          qty: 1,
          hargaSatuan: 10000,
          subtotal: 10000,
        },
      ],
      total: 10000,
      status: 'SUKSES',
    },
    {
      id: 1004,
      transaksiId: 1004,
      nomorReferensi: 'TRX-20261008-0004',
      waktu: new Date(Date.now() - 60 * 60000).toISOString(),
      pembeliNama: 'Dewi Lestari',
      pembeliKelas: 'X IPS 1',
      pembeliNis: '20241004',
      pembeliFotoUrl:
        'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=400',
      kartuUid: 'CARD-SISWA-04',
      items: [
        {
          menuId: 2,
          namaMenu: 'Es Teh Manis',
          qty: 1,
          hargaSatuan: 4000,
          subtotal: 4000,
        },
      ],
      total: 4000,
      status: 'VOID',
      voidAlasan: 'Salah input menu',
      voidAt: new Date(Date.now() - 55 * 60000).toISOString(),
      voidOleh: 'Kasir Kantin 1',
    },
    {
      id: 1005,
      transaksiId: 1005,
      nomorReferensi: 'TRX-20261008-0005',
      waktu: new Date(Date.now() - 30 * 60000).toISOString(),
      pembeliNama: 'Ahmad Fauzi',
      pembeliKelas: 'XII TKJ 2',
      pembeliNis: '20241005',
      pembeliFotoUrl:
        'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=400',
      kartuUid: 'CARD-SISWA-05',
      metodeBayar: 'TUNAI',
      uangDiterima: 20000,
      kembalian: 5000,
      items: [
        {
          menuId: 1,
          namaMenu: 'Nasi Kuning Komplit',
          qty: 1,
          hargaSatuan: 15000,
          subtotal: 15000,
        },
      ],
      total: 15000,
      status: 'SUKSES',
    },
  ]

  const currentSesiMock: MockSesiKasir = {
    id: 101,
    sekolahId: 1,
    titikKasirId: 1,
    titikKasirNama: 'Kasir 1 - Kantin Utama',
    tanggal: formatDateIso(new Date()),
    status: 'TERBUKA',
    dibukaAt: new Date(Date.now() - 180 * 60000).toISOString(),
    ditutupAt: null,
    ditutupOleh: null,
    autoTutup: false,
    uangFisik: null,
    selisih: null,
    catatan: null,
  }

  const getLiveRekap = () => {
    let jumlahSukses = 0
    let jumlahVoid = 0
    let totalBersih = 0
    let totalVoid = 0
    let jumlahTunai = 0
    let jumlahSaldo = 0
    let totalTunai = 0
    let totalSaldo = 0
    mockSesiTransactions.forEach((t) => {
      if (t.status === 'SUKSES') {
        jumlahSukses++
        totalBersih += t.total
        if (t.metodeBayar === 'TUNAI') {
          jumlahTunai++
          totalTunai += t.total
        } else {
          jumlahSaldo++
          totalSaldo += t.total
        }
      } else if (t.status === 'VOID') {
        jumlahVoid++
        totalVoid += t.total
      }
    })
    return {
      sesiKasirId: currentSesiMock.id,
      jumlahTransaksi: jumlahSukses,
      jumlahVoid,
      totalBruto: totalBersih + totalVoid,
      totalVoid,
      totalBersih,
      jumlahTunai,
      jumlahSaldo,
      totalTunai,
      totalSaldo,
    }
  }

  const riwayatStokList: MockRiwayatItem[] = [
    {
      id: 1,
      menuId: 1,
      menuNama: 'Nasi Kuning Komplit',
      arah: 'MASUK',
      jenis: 'BARANG_MASUK',
      qty: 30,
      hargaBeliSatuan: 10000,
      totalNilai: 300000,
      hppSnapshot: 10000,
      stokSetelah: 30,
      referensiTipe: 'BARANG_MASUK',
      referensiId: 'BM-20261001-001',
      alasan: 'Restock bahan baku harian',
      mutasiAsalId: null,
      sudahDibalik: 0,
      sisaDapatDibalik: 30,
      dapatDibalik: true,
      aktorId: 1,
      aktorNama: 'Deryl Fabiensyah',
      waktu: new Date(Date.now() - 3 * 86400000).toISOString(),
    },
    {
      id: 2,
      menuId: 1,
      menuNama: 'Nasi Kuning Komplit',
      arah: 'KELUAR',
      jenis: 'PENJUALAN',
      qty: 12,
      hargaBeliSatuan: null,
      totalNilai: null,
      hppSnapshot: 10000,
      stokSetelah: 18,
      referensiTipe: 'PENJUALAN',
      referensiId: 'TRX-20261002-0045',
      alasan: null,
      mutasiAsalId: null,
      sudahDibalik: null,
      sisaDapatDibalik: null,
      dapatDibalik: false,
      aktorId: 2,
      aktorNama: 'Kasir Kantin 1',
      waktu: new Date(Date.now() - 2 * 86400000).toISOString(),
    },
    {
      id: 3,
      menuId: 1,
      menuNama: 'Nasi Kuning Komplit',
      arah: 'KELUAR',
      jenis: 'BARANG_RUSAK',
      qty: 2,
      hargaBeliSatuan: null,
      totalNilai: null,
      hppSnapshot: 10000,
      stokSetelah: 16,
      referensiTipe: 'BARANG_RUSAK',
      referensiId: 'BR-20261003-0001',
      alasan: 'Kemasan rusak / tertindih',
      mutasiAsalId: null,
      sudahDibalik: null,
      sisaDapatDibalik: null,
      dapatDibalik: false,
      aktorId: 1,
      aktorNama: 'Deryl Fabiensyah',
      waktu: new Date(Date.now() - 86400000).toISOString(),
    },
    {
      id: 4,
      menuId: 1,
      menuNama: 'Nasi Kuning Komplit',
      arah: 'MASUK',
      jenis: 'OPNAME_MASUK',
      qty: 4,
      hargaBeliSatuan: null,
      totalNilai: null,
      hppSnapshot: 10000,
      stokSetelah: 20,
      referensiTipe: 'OPNAME_BATCH',
      referensiId: 'OPN-20261004-001',
      alasan: 'Hasil opname fisik sore hari',
      mutasiAsalId: null,
      sudahDibalik: null,
      sisaDapatDibalik: null,
      dapatDibalik: false,
      aktorId: 1,
      aktorNama: 'Deryl Fabiensyah',
      waktu: new Date(Date.now() - 43200000).toISOString(),
    },
    {
      id: 5,
      menuId: 2,
      menuNama: 'Es Teh Manis',
      arah: 'MASUK',
      jenis: 'BARANG_MASUK',
      qty: 50,
      hargaBeliSatuan: 2000,
      totalNilai: 100000,
      hppSnapshot: 2000,
      stokSetelah: 50,
      referensiTipe: 'BARANG_MASUK',
      referensiId: 'BM-20261002-002',
      alasan: null,
      mutasiAsalId: null,
      sudahDibalik: 0,
      sisaDapatDibalik: 50,
      dapatDibalik: true,
      aktorId: 1,
      aktorNama: 'Deryl Fabiensyah',
      waktu: new Date(Date.now() - 2 * 86400000).toISOString(),
    },
    {
      id: 6,
      menuId: 2,
      menuNama: 'Es Teh Manis',
      arah: 'KELUAR',
      jenis: 'PENJUALAN',
      qty: 30,
      hargaBeliSatuan: null,
      totalNilai: null,
      hppSnapshot: 2000,
      stokSetelah: 20,
      referensiTipe: 'PENJUALAN',
      referensiId: 'TRX-20261003-0112',
      alasan: null,
      mutasiAsalId: null,
      sudahDibalik: null,
      sisaDapatDibalik: null,
      dapatDibalik: false,
      aktorId: 2,
      aktorNama: 'Kasir Kantin 1',
      waktu: new Date(Date.now() - 36000000).toISOString(),
    },
  ]

  return {
    menuList,
    kategoriList,
    siswaList,
    adminSiswaExtras,
    siswaNonaktifList,
    setoranKasList,
    koreksiList,
    transaksiSesiTutupList,
    pengaturanKantin,
    titikKasirList,
    kerugianStokList,
    idempotencyStore,
    pendingTapStore,
    recordedTransactions,
    mockSesiTransactions,
    currentSesiMock,
    riwayatStokList,
    nextUniqueTrxId,
    getLiveRekap,
  }
}
