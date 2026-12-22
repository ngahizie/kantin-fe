import { formatDateTime, formatRupiah } from '@/lib/formatters'
import { exportTableToPdf } from '@/lib/pdfExport'
import { escapeHtml } from '@/lib/utils'
import {
  resolveTitikDanPetugas,
  type ProfilSiswaRiwayat,
  type RiwayatBelanjaSiswaItem,
} from './types'

export function resolveRiwayatReceiptMeta(trx: RiwayatBelanjaSiswaItem) {
  const isTopup = trx.jenis.startsWith('TOPUP')
  const isRefund = trx.jenis === 'REFUND'
  const isKoreksi = trx.jenis === 'KOREKSI'

  const receiptTitle = isTopup
    ? 'BUKTI ISI SALDO (TOP-UP)'
    : isRefund
      ? 'BUKTI PENGEMBALIAN SALDO'
      : isKoreksi
        ? 'BUKTI PENYESUAIAN SALDO'
        : 'STRUK TRANSAKSI DIGITAL KASIR'

  const totalLabel = isTopup
    ? 'TOTAL SALDO MASUK:'
    : isRefund
      ? 'TOTAL PENGEMBALIAN:'
      : isKoreksi
        ? 'NOMINAL PENYESUAIAN:'
        : 'TOTAL POTONG SALDO:'

  return { receiptTitle, totalLabel }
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
  const { receiptTitle, totalLabel } = resolveRiwayatReceiptMeta(trx)
  const totalSign = trx.arah === 'KREDIT' ? '+' : '-'

  const itemsHtml =
    trx.items && trx.items.length > 0
      ? trx.items
          .map(
            (it) => `
          <tr>
            <td style="font-weight: bold; width: 28px; padding: 3px 0; vertical-align: top;">${escapeHtml(it.qty)}x</td>
            <td style="padding: 3px 0; vertical-align: top;">${escapeHtml(it.nama)}</td>
            <td style="text-align: right; font-weight: bold; white-space: nowrap; padding: 3px 0; vertical-align: top;">${escapeHtml(formatRupiah(it.subtotal))}</td>
          </tr>
        `
          )
          .join('')
      : `<tr><td colspan="3" style="padding: 6px 0; color: #444; font-style: italic;">${escapeHtml(trx.keterangan || 'Transaksi Kantin')}</td></tr>`

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Struk Transaksi - ${escapeHtml(trx.referensiId)}</title>
  <style>
    @page { margin: 6mm auto; size: 80mm auto; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: 'Courier New', Courier, monospace, sans-serif;
      font-size: 11px; line-height: 1.4; color: #000; background: #fff;
      width: 72mm; margin: 0 auto; padding: 2mm 0; overflow-wrap: anywhere;
    }
    .header { text-align: center; padding-bottom: 8px; border-bottom: 1px dashed #000; }
    .store-name { font-size: 14px; font-weight: bold; text-transform: uppercase; letter-spacing: 0.5px; }
    .sub-title { font-size: 9px; color: #333; margin-top: 2px; font-weight: bold; text-transform: uppercase; }
    .ref-badge { display: inline-block; margin-top: 6px; padding: 2px 8px; font-size: 11px; font-weight: bold; border: 1px solid #000; border-radius: 4px; background: #f8fafc; word-break: break-all; }
    .info-section { padding: 8px 0; border-bottom: 1px dashed #000; font-size: 11px; }
    .info-row { display: flex; justify-content: space-between; margin-bottom: 3px; }
    .info-label { color: #444; }
    .info-value { font-weight: bold; text-align: right; }
    .student-box { border: 1px solid #000; border-radius: 4px; padding: 6px 8px; margin: 8px 0; background: #fafafa; }
    .student-title { font-size: 9px; color: #555; text-transform: uppercase; font-weight: bold; margin-bottom: 2px; }
    .order-section { padding: 8px 0; }
    .order-title { font-size: 10px; font-weight: bold; text-transform: uppercase; margin-bottom: 4px; }
    .items-table { width: 100%; border-collapse: collapse; font-size: 11px; }
    .total-box { padding-top: 8px; border-top: 2px solid #000; margin-top: 6px; }
    .total-row { display: flex; justify-content: space-between; font-size: 13px; font-weight: bold; }
    .balance-row { display: flex; justify-content: space-between; font-size: 11px; color: #333; margin-top: 4px; }
    .footer { text-align: center; padding-top: 8px; border-top: 1px dashed #000; margin-top: 8px; font-size: 9px; color: #444; line-height: 1.3; }
    .footer-brand { margin-top: 4px; font-weight: bold; letter-spacing: 1px; color: #222; }
  </style>
</head>
<body>
  <div class="header">
    <img src="/logo.png" style="height: 28px; width: auto; margin-bottom: 4px;" alt="Logo Skoolia" />
    <div class="store-name">KANTIN SKOOLIA</div>
    <div class="sub-title">${escapeHtml(receiptTitle)}</div>
    <div>
      <div style="font-size: 8px; color: #666; margin-top: 4px;">NO. REFERENSI TRANSAKSI:</div>
      <div class="ref-badge">${escapeHtml(trx.referensiId)}</div>
    </div>
  </div>

  <div class="info-section">
    <div class="info-row">
      <span class="info-label">Waktu:</span>
      <span class="info-value">${escapeHtml(formatDateTime(trx.waktu))}</span>
    </div>
    <div class="info-row">
      <span class="info-label">Lokasi / Titik:</span>
      <span class="info-value">${escapeHtml(titik)}</span>
    </div>
    <div class="info-row">
      <span class="info-label">Petugas:</span>
      <span class="info-value">${escapeHtml(petugas)}</span>
    </div>
  </div>

  <div class="student-box">
    <div class="student-title">Identitas Siswa:</div>
    <div class="info-row" style="margin-bottom: 2px;">
      <span style="font-weight: bold; font-size: 11px;">${escapeHtml(profil.nama)}</span>
      <span style="font-size: 10px; color: #333;">NIS: ${escapeHtml(profil.nis)}</span>
    </div>
    <div class="info-row">
      <span class="info-label">Kelas:</span>
      <span style="font-weight: bold;">${escapeHtml(profil.kelas)}</span>
    </div>
  </div>

  <div class="order-section">
    <div class="order-title">${trx.items && trx.items.length > 0 ? 'Daftar Pesanan:' : 'Rincian Transaksi:'}</div>
    <table class="items-table">
      ${itemsHtml}
    </table>
  </div>

  <div class="total-box">
    <div class="total-row">
      <span>${escapeHtml(totalLabel)}</span>
      <span>${escapeHtml(totalSign)} ${escapeHtml(formatRupiah(trx.nominal))}</span>
    </div>
    <div class="balance-row">
      <span>Sisa Saldo Kartu:</span>
      <span style="font-weight: bold;">${escapeHtml(formatRupiah(trx.saldoSetelah))}</span>
    </div>
  </div>

  <div class="footer">
    <p>Simpan bukti ini sebagai bukti transaksi resmi kantin sekolah.</p>
    <p class="footer-brand">*** KANTIN SKOOLIA ***</p>
  </div>
</body>
</html>`
}
