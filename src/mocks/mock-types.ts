import type {
  KartuSiswaMock,
  KerugianStokMock,
  MenuItemMock,
  MutasiKoreksiMock,
  PengaturanKantinMock,
  SetoranKasTUMock,
  SiswaNonaktifMock,
  TitikKasirMock,
  TransaksiSesiTutupMock,
} from './mock-data'

export interface MockResponseData {
  code?: number
  responseCode?: number
  status?: string
  message?: string
  data?: unknown
  total?: number
  showing?: number
  totalPages?: number
  currentPage?: number
  kekurangan?: number
}

export interface MockHttpResponse {
  status: number
  data: MockResponseData | Blob
  headers?: Record<string, string>
}

export interface MockRequestContext {
  url: string
  method: string
  dataRaw: unknown
  payload: Record<string, unknown>
  params?: Record<string, unknown>
  headers?: Record<string, unknown>
}

export interface MockSesiTrxItem {
  id: number
  transaksiId?: number
  nomorReferensi: string
  waktu: string
  pembeliNama: string
  pembeliKelas?: string | null
  pembeliNis?: string | null
  pembeliFotoUrl?: string | null
  kartuUid?: string
  metodeBayar?: 'SALDO' | 'TUNAI'
  uangDiterima?: number | null
  kembalian?: number | null
  items: {
    menuId: number
    namaMenu: string
    qty: number
    hargaSatuan: number
    subtotal: number
  }[]
  total: number
  status: 'SUKSES' | 'VOID'
  voidAlasan?: string | null
  voidAt?: string | null
  voidOleh?: string | null
}

export interface MockRiwayatItem {
  id: number
  menuId: number
  menuNama: string
  arah: 'MASUK' | 'KELUAR'
  jenis: string
  qty: number
  hargaBeliSatuan: number | null
  totalNilai: number | null
  hppSnapshot: number
  stokSetelah: number
  referensiTipe: string
  referensiId: string
  alasan: string | null
  mutasiAsalId: number | null
  sudahDibalik: number | null
  sisaDapatDibalik: number | null
  dapatDibalik: boolean
  aktorId: number
  aktorNama?: string | null
  waktu: string
}

export interface MockPendingTapEntry {
  pendingId: number
  idempotencyKey: string
  kartuUid: string
  titikKasirId: number
  siswaUid: string
  total: number
  items: { menu_id: number; qty: number }[]
  status: 'MENUNGGU' | 'DIKONFIRMASI' | 'DIBATALKAN'
  confirmedResponse?: { status: number; data: MockResponseData }
}

export interface MockRecordedTransaction {
  total: number
  nomorStruk: string
  siswaUid?: string
  metodeBayar: 'SALDO' | 'TUNAI'
  uangDiterima?: number | null
  kembalian?: number | null
  items: { menuId: number; qty: number }[]
}

export interface MockSesiKasir {
  id: number
  sekolahId: number
  titikKasirId: number
  titikKasirNama: string
  tanggal: string
  status: 'TERBUKA' | 'DITUTUP'
  dibukaAt: string
  ditutupAt: string | null
  ditutupOleh: number | null
  autoTutup: boolean
  uangFisik: number | null
  selisih: number | null
  catatan: string | null
}

export interface TransaksiCartItem {
  menu_id: number
  qty: number
}

export interface TransaksiPayload {
  kartu_uid?: string
  items?: TransaksiCartItem[]
}

export interface MockState {
  menuList: MenuItemMock[]
  kategoriList: { id: number; nama: string; is_active?: boolean; menuCount?: number }[]
  siswaList: KartuSiswaMock[]
  adminSiswaExtras: Map<
    number,
    {
      nisn?: string | null
      aktif: boolean
      nomorKartu?: string | null
      hubunganOrangTua?: string | null
    }
  >
  siswaNonaktifList: SiswaNonaktifMock[]
  setoranKasList: SetoranKasTUMock[]
  koreksiList: MutasiKoreksiMock[]
  transaksiSesiTutupList: TransaksiSesiTutupMock[]
  pengaturanKantin: PengaturanKantinMock
  titikKasirList: TitikKasirMock[]
  kerugianStokList: KerugianStokMock[]
  idempotencyStore: Map<string, { status: number; data: MockResponseData }>
  pendingTapStore: Map<number, MockPendingTapEntry>
  recordedTransactions: Map<number, MockRecordedTransaction>
  mockSesiTransactions: MockSesiTrxItem[]
  currentSesiMock: MockSesiKasir
  riwayatStokList: MockRiwayatItem[]
  nextUniqueTrxId: () => number
  getLiveRekap: () => {
    sesiKasirId: number
    jumlahTransaksi: number
    jumlahVoid: number
    totalBruto: number
    totalVoid: number
    totalBersih: number
    jumlahTunai: number
    jumlahSaldo: number
    totalTunai: number
    totalSaldo: number
  }
}

export type MockRouteHandler = (
  ctx: MockRequestContext,
  state: MockState
) => MockHttpResponse | null
