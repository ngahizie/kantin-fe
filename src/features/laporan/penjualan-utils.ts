import { formatDateIso, formatDateTime, formatNumber, formatRupiah } from '@/lib/formatters'
import { exportMultiSectionPdf } from '@/lib/pdfExport'
import type {
  BarisPenjualanItem,
  BarisPenjualanKasir,
  BarisPenjualanKategori,
  RingkasanPenjualan,
} from './types'

export const getItemId = (i: BarisPenjualanItem) => i.menuId ?? i.kunciId ?? 0
export const getItemOmset = (i: BarisPenjualanItem) => i.total ?? i.penjualanBersih ?? 0
export const getItemModal = (i: BarisPenjualanItem) => i.modal ?? i.totalHpp ?? 0
export const getItemLaba = (i: BarisPenjualanItem) =>
  i.laba ?? i.labaKotor ?? getItemOmset(i) - getItemModal(i)
export const getItemMargin = (i: BarisPenjualanItem) => i.marginPersen ?? i.margin ?? 0
export const getItemHarga = (i: BarisPenjualanItem) =>
  i.hargaSatuan ?? i.hargaJual ?? (i.qty > 0 ? Math.round(getItemOmset(i) / i.qty) : 0)
export const getItemUnitModal = (i: BarisPenjualanItem) =>
  i.hpp ?? (i.qty > 0 ? Math.round(getItemModal(i) / i.qty) : 0)

export const getKatId = (k: BarisPenjualanKategori) => k.kategoriId ?? k.kunciId ?? 0
export const getKatOmset = (k: BarisPenjualanKategori) =>
  k.total ?? k.penjualanBersih ?? 0
export const getKatModal = (k: BarisPenjualanKategori) => k.modal ?? k.totalHpp ?? 0
export const getKatLaba = (k: BarisPenjualanKategori) =>
  k.laba ?? k.labaKotor ?? getKatOmset(k) - getKatModal(k)
export const getKatMargin = (k: BarisPenjualanKategori) =>
  k.marginPersen ?? k.margin ?? 0

export function exportPenjualanPdf(params: {
  isAdmin: boolean
  dateFilterLabel: string
  ringkasan: RingkasanPenjualan
  items: BarisPenjualanItem[]
  kategoris: BarisPenjualanKategori[]
  kasirs: BarisPenjualanKasir[]
}) {
  const { isAdmin, dateFilterLabel, ringkasan, items, kategoris, kasirs } = params
  const summaryPenjualanBersih = ringkasan.penjualanBersih ?? 0
  const summaryTotalModal = ringkasan.totalModal ?? 0
  const summaryLaba = ringkasan.laba ?? 0
  const summaryMargin = ringkasan.marginPersen ?? 0

  const exportItems = items.map((item) => ({
    menuId: getItemId(item),
    nama: item.nama || '-',
    kategoriNama: item.kategoriNama || 'Umum',
    qty: item.qty ?? 0,
    hargaSatuan: getItemHarga(item),
    total: getItemOmset(item),
    ...(!isAdmin
      ? {
          hpp: getItemUnitModal(item),
          modal: getItemModal(item),
          laba: getItemLaba(item),
          marginPersen: getItemMargin(item),
        }
      : {}),
  }))

  const exportKategoris = kategoris.map((kat) => ({
    kategoriId: getKatId(kat),
    nama: kat.nama || '-',
    jumlahItem: kat.jumlahItem ?? '-',
    qty: kat.qty ?? 0,
    total: getKatOmset(kat),
    ...(!isAdmin
      ? {
          modal: getKatModal(kat),
          laba: getKatLaba(kat),
          marginPersen: getKatMargin(kat),
        }
      : {}),
  }))

  exportMultiSectionPdf({
    filename: `Laporan_Penjualan_Kantin_${formatDateIso(new Date())}`,
    title: isAdmin ? 'LAPORAN PENJUALAN' : 'LAPORAN PENJUALAN & KEUNTUNGAN',
    subtitle: 'Rincian Penjualan Menu, Kategori, dan Titik Kasir',
    metadata: isAdmin
      ? {
          'Tanggal Cetak': formatDateTime(new Date()),
          'Periode Laporan': dateFilterLabel,
          'Total Penjualan Akhir': formatRupiah(summaryPenjualanBersih),
          'Total Transaksi': `${formatNumber(ringkasan.jumlahTransaksi ?? 0)} Trx`,
        }
      : {
          'Tanggal Cetak': formatDateTime(new Date()),
          'Periode Laporan': dateFilterLabel,
          'Total Penjualan Akhir': formatRupiah(summaryPenjualanBersih),
          'Total Harga Modal': formatRupiah(summaryTotalModal),
          'Total Keuntungan': formatRupiah(summaryLaba),
          'Rata-rata Persen Untung': `${summaryMargin}%`,
        },
    sections: [
      {
        sectionTitle: '1. Rincian Penjualan per Item Menu',
        columns: [
          { header: 'No' },
          { header: 'Nama Menu', key: 'nama' },
          { header: 'Kategori', key: 'kategoriNama' },
          { header: 'Qty Terjual', key: 'qty' },
          {
            header: 'Harga Satuan',
            key: 'hargaSatuan',
            formatter: (v) => formatRupiah(Number(v ?? 0)),
          },
          ...(!isAdmin
            ? [
                {
                  header: 'Modal Satuan',
                  key: 'hpp',
                  formatter: (v: unknown) => formatRupiah(Number(v ?? 0)),
                },
              ]
            : []),
          {
            header: 'Total Penjualan',
            key: 'total',
            formatter: (v) => formatRupiah(Number(v ?? 0)),
          },
          ...(!isAdmin
            ? [
                {
                  header: 'Total Modal',
                  key: 'modal',
                  formatter: (v: unknown) => formatRupiah(Number(v ?? 0)),
                },
                {
                  header: 'Keuntungan',
                  key: 'laba',
                  formatter: (v: unknown) => formatRupiah(Number(v ?? 0)),
                },
                {
                  header: 'Persen Untung',
                  key: 'marginPersen',
                  formatter: (v: unknown) => `${Number(v ?? 0)}%`,
                },
              ]
            : []),
        ],
        data: exportItems,
        summaryRow: {
          no: '',
          nama: '',
          kategoriNama: '',
          qty: `${items.reduce((acc, i) => acc + (i.qty || 0), 0)}`,
          hargaSatuan: '',
          ...(!isAdmin ? { hpp: '' } : {}),
          total: formatRupiah(summaryPenjualanBersih),
          ...(!isAdmin
            ? {
                modal: formatRupiah(summaryTotalModal),
                laba: formatRupiah(summaryLaba),
                marginPersen: `${summaryMargin}%`,
              }
            : {}),
        },
      },
      {
        sectionTitle: '2. Ringkasan Penjualan per Kategori',
        columns: [
          { header: 'No' },
          { header: 'Nama Kategori', key: 'nama' },
          { header: 'Jumlah Item', key: 'jumlahItem' },
          { header: 'Total Qty', key: 'qty' },
          {
            header: 'Total Penjualan',
            key: 'total',
            formatter: (v) => formatRupiah(Number(v ?? 0)),
          },
          ...(!isAdmin
            ? [
                {
                  header: 'Total Modal',
                  key: 'modal',
                  formatter: (v: unknown) => formatRupiah(Number(v ?? 0)),
                },
                {
                  header: 'Keuntungan',
                  key: 'laba',
                  formatter: (v: unknown) => formatRupiah(Number(v ?? 0)),
                },
                {
                  header: 'Persen Untung',
                  key: 'marginPersen',
                  formatter: (v: unknown) => `${Number(v ?? 0)}%`,
                },
              ]
            : []),
        ],
        data: exportKategoris,
        summaryRow: {
          no: '',
          nama: '',
          jumlahItem: '',
          qty: `${kategoris.reduce((acc, k) => acc + (k.qty || 0), 0)}`,
          total: formatRupiah(summaryPenjualanBersih),
          ...(!isAdmin
            ? {
                modal: formatRupiah(summaryTotalModal),
                laba: formatRupiah(summaryLaba),
                marginPersen: `${summaryMargin}%`,
              }
            : {}),
        },
      },
      {
        sectionTitle: '3. Performa Titik Kasir POS',
        columns: [
          { header: 'No' },
          { header: 'Titik Kasir', key: 'namaTitikKasir' },
          { header: 'Petugas Jaga', key: 'petugas' },
          { header: 'Jumlah Trx', key: 'jumlahTransaksi' },
          {
            header: 'Total Penjualan (Sebelum Refund)',
            key: 'penjualanBruto',
            formatter: (v) => formatRupiah(Number(v ?? 0)),
          },
          {
            header: 'Nilai Refund',
            key: 'nilaiVoid',
            formatter: (v) => formatRupiah(Number(v ?? 0)),
          },
          {
            header: 'Total Penjualan Akhir',
            key: 'penjualanBersih',
            formatter: (v) => formatRupiah(Number(v ?? 0)),
          },
        ],
        data: kasirs.map((k) => ({ ...k })),
        summaryRow: {
          no: '',
          namaTitikKasir: '',
          petugas: '',
          jumlahTransaksi: `${kasirs.reduce((acc, k) => acc + (k.jumlahTransaksi || 0), 0)}`,
          penjualanBruto: formatRupiah(kasirs.reduce((acc, k) => acc + (k.penjualanBruto || 0), 0)),
          nilaiVoid: formatRupiah(kasirs.reduce((acc, k) => acc + (k.nilaiVoid || 0), 0)),
          penjualanBersih: formatRupiah(kasirs.reduce((acc, k) => acc + (k.penjualanBersih || 0), 0)),
        },
      },
    ],
  })
}
