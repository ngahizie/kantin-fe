import { formatDateIso, formatDateTime, formatRupiah, formatTableEnumLabel } from '@/lib/formatters'
import { exportTableToPdf } from '@/lib/pdfExport'
import { escapeHtml } from '@/lib/utils'
import type { MutasiKoreksiItem } from './types'

export function formatSiswaInfoPlain(info?: string | null): string {
  if (!info) return ''
  return info.replace(/\s*\((NIS:\s*[^)]+)\)/gi, ', $1').trim()
}

export function exportKoreksiPdf(filteredKoreksi: MutasiKoreksiItem[]) {
  const filteredKredit = filteredKoreksi
    .filter((item) => item.arah === 'KREDIT')
    .reduce((acc, item) => acc + item.nominal, 0)
  const filteredDebit = filteredKoreksi
    .filter((item) => item.arah === 'DEBIT')
    .reduce((acc, item) => acc + item.nominal, 0)

  exportTableToPdf({
    filename: `Catatan_Penyesuaian_Saldo_Bendahara_${formatDateIso(new Date())}`,
    title: 'LAPORAN PENYESUAIAN SALDO BENDAHARA',
    subtitle: 'Rekap riwayat penyesuaian saldo kantin',
    metadata: {
      'Tanggal Cetak': formatDateTime(new Date()),
      'Total Penyesuaian': `${filteredKoreksi.length} transaksi`,
      'Total Penambahan Saldo (+)': formatRupiah(filteredKredit),
      'Total Pengurangan Saldo (-)': formatRupiah(filteredDebit),
    },
    columns: [
      { header: 'Ref ID', key: 'referensi_id' },
      { header: 'Waktu', key: 'waktu' },
      { header: 'Siswa', key: 'siswa' },
      { header: 'Jenis', key: 'jenis_koreksi' },
      { header: 'Jenis Perubahan', key: 'arah' },
      { header: 'Nominal', key: 'nominal' },
      { header: 'Saldo Sebelum', key: 'saldo_sebelum' },
      { header: 'Saldo Setelah', key: 'saldo_setelah' },
      { header: 'Alasan', key: 'alasan' },
      { header: 'Bendahara', key: 'bendahara_nama' },
    ],
    data: filteredKoreksi.map((item) => ({
      referensi_id: item.referensi_id,
      waktu: formatDateTime(item.waktu),
      siswa: item.siswa_info
        ? `${item.siswa_nama} — ${formatSiswaInfoPlain(item.siswa_info)}`
        : item.siswa_nama,
      jenis_koreksi: formatTableEnumLabel(item.jenis_koreksi),
      arah: item.arah === 'KREDIT' ? '+ Penambahan' : '- Pengurangan',
      nominal: formatRupiah(item.nominal),
      saldo_sebelum: formatRupiah(item.saldo_sebelum),
      saldo_setelah: formatRupiah(item.saldo_setelah),
      alasan: item.alasan,
      bendahara_nama: item.bendahara_nama,
    })),
  })
}

export function buildKoreksiBeritaAcaraHtml(params: {
  item: MutasiKoreksiItem
  schoolName?: string | null
  kepalaSekolah: string
}): string {
  const { item, schoolName, kepalaSekolah } = params
  const siswaDisplay = item.siswa_info
    ? `${item.siswa_nama} — ${formatSiswaInfoPlain(item.siswa_info)}`
    : item.siswa_nama
  const jenisPerubahan =
    item.arah === 'DEBIT' ? 'PENGURANGAN SALDO' : 'PENAMBAHAN SALDO'
  const terkaitRow = item.transaksi_terkait_id
    ? `<div class="row">
        <span class="label">Transaksi Kasir Terkait:</span>
        <span class="val mono">${escapeHtml(item.transaksi_terkait_id)}${
          item.sesi_kasir_id ? ` (Sesi #${escapeHtml(String(item.sesi_kasir_id))})` : ''
        }</span>
      </div>`
    : ''

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>Berita Acara Penyesuaian Saldo - ${escapeHtml(item.referensi_id)}</title>
  <style>
    @page { size: A4 portrait; margin: 0; }
    * { box-sizing: border-box; }
    body {
      margin: 0; padding: 20mm;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      color: #111827; background: #ffffff; font-size: 12px; line-height: 1.5;
    }
    .doc { max-width: 680px; margin: 0 auto; }
    .header { text-align: center; border-bottom: 1.5px solid #e5e7eb; padding-bottom: 14px; margin-bottom: 18px; }
    .header h1 { margin: 0; font-size: 16px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; }
    .header .sub { margin: 2px 0 6px; font-size: 11px; color: #6b7280; }
    .header h2 { margin: 0 0 4px; font-size: 13px; font-weight: 700; color: #d97706; text-transform: uppercase; letter-spacing: 0.04em; }
    .header .doc-no { margin: 0; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; color: #6b7280; }
    .section { margin-bottom: 16px; }
    .row { display: flex; justify-content: space-between; gap: 16px; padding: 4px 0; }
    .label { color: #6b7280; }
    .val { font-weight: 600; text-align: right; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    .summary-box { border: 1px solid #e5e7eb; background: #f9fafb; border-radius: 8px; padding: 12px 14px; margin-bottom: 16px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    .summary-box .row.total { border-top: 1px solid #e5e7eb; margin-top: 6px; padding-top: 8px; }
    .primary { color: #1d4ed8; font-weight: 700; }
    .reason-box { border: 1px solid #e5e7eb; background: #f9fafb; border-radius: 6px; padding: 10px 12px; margin-bottom: 28px; }
    .reason-title { display: block; font-size: 10px; font-weight: 600; color: #6b7280; margin-bottom: 4px; }
    .reason-text { margin: 0; font-style: italic; font-size: 11.5px; }
    .signatures { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; text-align: center; margin-top: 32px; }
    .sig-label { color: #6b7280; margin: 0 0 56px; }
    .sig-name { font-weight: 600; text-decoration: underline; margin: 0; }
  </style>
</head>
<body>
  <div class="doc">
    <div class="header">
      <h1>${escapeHtml(schoolName || 'KANTIN SEKOLAH')}</h1>
      <p class="sub">BAGIAN KEUANGAN &amp; BENDAHARA SEKOLAH</p>
      <h2>BERITA ACARA PENYESUAIAN SALDO KANTIN</h2>
      <p class="doc-no">Nomor Dokumen: ${escapeHtml(item.referensi_id)}</p>
    </div>

    <div class="section">
      <div class="row">
        <span class="label">Waktu Pencatatan:</span>
        <span class="val">${escapeHtml(formatDateTime(item.waktu))}</span>
      </div>
      <div class="row">
        <span class="label">Siswa Penerima Koreksi:</span>
        <span class="val">${escapeHtml(siswaDisplay)}</span>
      </div>
      <div class="row">
        <span class="label">Jenis Masalah:</span>
        <span class="val">${escapeHtml(formatTableEnumLabel(item.jenis_koreksi))}</span>
      </div>
      ${terkaitRow}
    </div>

    <div class="summary-box">
      <div class="row">
        <span>Jenis Perubahan:</span>
        <span class="val">${escapeHtml(jenisPerubahan)}</span>
      </div>
      <div class="row">
        <span>Nominal Koreksi:</span>
        <span class="val primary">${escapeHtml(formatRupiah(item.nominal))}</span>
      </div>
      <div class="row total">
        <span>Saldo Awal → Saldo Baru:</span>
        <span class="val">${escapeHtml(formatRupiah(item.saldo_sebelum))} → ${escapeHtml(formatRupiah(item.saldo_setelah))}</span>
      </div>
    </div>

    <div class="reason-box">
      <span class="reason-title">Alasan Penyesuaian Wajib:</span>
      <p class="reason-text">"${escapeHtml(item.alasan)}"</p>
    </div>

    <div class="signatures">
      <div>
        <p class="sig-label">Otorisator Bendahara,</p>
        <p class="sig-name">${escapeHtml(item.bendahara_nama)}</p>
      </div>
      <div>
        <p class="sig-label">Mengetahui Kepala Sekolah,</p>
        <p class="sig-name">${escapeHtml(kepalaSekolah)}</p>
      </div>
    </div>
  </div>
</body>
</html>`
}
