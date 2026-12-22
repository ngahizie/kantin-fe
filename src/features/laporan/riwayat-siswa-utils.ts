import { formatDateTime, formatRupiah } from '@/lib/formatters'
import { exportTableToPdf } from '@/lib/pdfExport'
import {
  buildThermalReceiptHtml,
  resolveReceiptMeta,
} from './receipt-html'
import {
  resolveTitikDanPetugas,
  type ProfilSiswaRiwayat,
  type RiwayatBelanjaSiswaItem,
} from './types'

export function resolveRiwayatReceiptMeta(trx: RiwayatBelanjaSiswaItem) {
  return resolveReceiptMeta(trx.jenis)
}

export function exportRiwayatSiswaPdf(
  profil: ProfilSiswaRiwayat,
  filteredRiwayat: RiwayatBelanjaSiswaItem[]
) {
  const exportRows = filteredRiwayat.map((trx) => {
    const itemStr =
      trx.items && trx.items.length > 0
        ? trx.items.map((i) => `${i.qty}x ${i.nama}`).join(', ')
        : '-'

    return {
      waktu: formatDateTime(trx.waktu),
      referensiId: trx.referensiId,
      jenis: trx.jenis === 'VOID' ? 'REFUND' : trx.jenis,
      titikKasir: trx.titikKasir,
      petugas: trx.petugas,
      daftarItem: itemStr,
      keterangan: trx.keterangan,
      nominal:
        trx.arah === 'DEBIT'
          ? `-${formatRupiah(trx.nominal)}`
          : `+${formatRupiah(trx.nominal)}`,
      saldoSetelah: formatRupiah(trx.saldoSetelah),
    }
  })

  const totalNominal = filteredRiwayat.reduce(
    (acc, trx) => acc + (trx.arah === 'DEBIT' ? -trx.nominal : trx.nominal),
    0
  )

  exportTableToPdf({
    filename: `Rekening_Koran_${profil.nis}_${profil.nama.replace(/\s+/g, '_')}`,
    title: `REKENING KORAN & HISTORI TRANSAKSI - ${profil.nama.toUpperCase()}`,
    subtitle: 'Laporan Transaksi & Mutasi Saldo Kartu Digital',
    metadata: {
      NIS: profil.nis,
      Kelas: profil.kelas,
      'Nama Wali Murid': profil.parentName,
      'Kontak Wali': profil.parentPhone,
      'Saldo Terkini': formatRupiah(profil.saldo),
      'Limit Harian': formatRupiah(profil.limitHarian),
      'Tanggal Cetak': formatDateTime(new Date()),
    },
    columns: [
      { header: 'No' },
      { header: 'Waktu Transaksi', key: 'waktu' },
      { header: 'No. Transaksi', key: 'referensiId' },
      { header: 'Jenis Mutasi', key: 'jenis' },
      { header: 'Titik Kasir', key: 'titikKasir' },
      { header: 'Petugas', key: 'petugas' },
      { header: 'Item / Menu yang Dibeli', key: 'daftarItem' },
      { header: 'Keterangan', key: 'keterangan' },
      { header: 'Nominal', key: 'nominal' },
      { header: 'Saldo Akhir', key: 'saldoSetelah' },
    ],
    data: exportRows,
    summaryRow: {
      no: '',
      waktu: '',
      referensiId: '',
      jenis: '',
      titikKasir: '',
      petugas: '',
      daftarItem: '',
      keterangan: '',
      nominal:
        (totalNominal < 0 ? '-' : '+') + formatRupiah(Math.abs(totalNominal)),
      saldoSetelah: '',
    },
  })
}

export function buildRiwayatReceiptHtml(
  trx: RiwayatBelanjaSiswaItem,
  profil: ProfilSiswaRiwayat
): string {
  const { titik, petugas } = resolveTitikDanPetugas(trx)

  return buildThermalReceiptHtml({
    storeName: 'Kantin Skoolia',
    jenis: trx.jenis,
    arah: trx.arah,
    referensiId: trx.referensiId,
    waktu: trx.waktu,
    titik,
    petugas,
    siswaNama: profil.nama,
    siswaKelas: profil.kelas,
    siswaNis: profil.nis,
    showStudentBox: true,
    items: trx.items,
    keterangan: trx.keterangan,
    nominal: trx.nominal,
    saldoSetelah: trx.saldoSetelah,
    saldoLabel: 'Sisa Saldo Kartu:',
    footerNote: 'Simpan bukti ini sebagai bukti transaksi resmi kantin sekolah.',
  })
}
