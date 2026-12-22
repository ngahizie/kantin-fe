import { formatDateTime, formatRupiah } from '@/lib/formatters'
import { escapeHtml } from '@/lib/utils'

interface ThermalReceiptItem {
  qty: number
  nama: string
  subtotal: number
}

interface ThermalReceiptOptions {
  storeName?: string
  jenis?: string
  arah: 'KREDIT' | 'DEBIT' | string
  referensiId: string
  waktu: string
  titik: string
  petugas: string
  siswaNama: string
  siswaKelas: string
  siswaNis?: string
  showStudentBox?: boolean
  items?: ThermalReceiptItem[]
  keterangan?: string
  nominal: number
  saldoSetelah: number
  saldoLabel?: string
  footerNote?: string
}

export function resolveReceiptMeta(jenis?: string) {
  const isTopup = Boolean(jenis?.startsWith('TOPUP'))
  const isRefund = jenis === 'REFUND'
  const isKoreksi = jenis === 'KOREKSI'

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

/**
 * Membangun dokumen HTML struk thermal 80mm yang konsisten dan aman dari XSS
 * untuk seluruh halaman cetak riwayat transaksi.
 */
export function buildThermalReceiptHtml(
  options: ThermalReceiptOptions
): string {
  const {
    storeName = 'Kantin SKOOLIA',
    jenis,
    arah,
    referensiId,
    waktu,
    titik,
    petugas,
    siswaNama,
    siswaKelas,
    siswaNis,
    showStudentBox = false,
    items,
    keterangan,
    nominal,
    saldoSetelah,
    saldoLabel = 'Sisa Saldo Kartu:',
    footerNote = 'Simpan bukti ini sebagai bukti transaksi resmi kantin sekolah.',
  } = options

  const { receiptTitle, totalLabel } = resolveReceiptMeta(jenis)
  const totalSign = arah === 'KREDIT' ? '+' : '-'

  const safeStoreName = escapeHtml(storeName.trim().toUpperCase())
  const safeTitle = escapeHtml(receiptTitle)
  const safeRefId = escapeHtml(referensiId)
  const safeWaktu = escapeHtml(formatDateTime(waktu))
  const safeTitik = escapeHtml(titik)
  const safePetugas = escapeHtml(petugas)
  const safeSiswaNama = escapeHtml(siswaNama)
  const safeSiswaKelas = escapeHtml(siswaKelas)
  const safeSiswaNis = siswaNis ? escapeHtml(siswaNis) : ''
  const safeTotalLabel = escapeHtml(totalLabel)
  const safeSaldoLabel = escapeHtml(saldoLabel)
  const safeFooterNote = escapeHtml(footerNote)
  const safeKeterangan = escapeHtml(keterangan || 'Transaksi Kantin')

  const hasItems = Boolean(items && items.length > 0)

  const itemsBodyHtml = hasItems
    ? items!
        .map(
          (it) => `
          <tr>
            <td class="item-qty">${escapeHtml(it.qty)}x</td>
            <td class="item-name">${escapeHtml(it.nama)}</td>
            <td class="text-right item-price">${escapeHtml(formatRupiah(it.subtotal))}</td>
          </tr>
        `
        )
        .join('')
    : `<tr><td colspan="3" class="item-empty">${safeKeterangan}</td></tr>`

  const studentInfoHtml = showStudentBox
    ? `
  <div class="student-box">
    <div class="student-title">Identitas Siswa:</div>
    <div class="info-row" style="margin-bottom: 2px;">
      <span style="font-weight: bold; font-size: 11px;">${safeSiswaNama}</span>
      ${safeSiswaNis ? `<span style="font-size: 10px; color: #333;">NIS: ${safeSiswaNis}</span>` : ''}
    </div>
    <div class="info-row">
      <span class="info-label">Kelas:</span>
      <span style="font-weight: bold;">${safeSiswaKelas}</span>
    </div>
  </div>
`
    : ''

  const inlineStudentRowHtml = !showStudentBox
    ? `
    <div class="info-row">
      <span class="info-label">Siswa:</span>
      <span class="info-value">${safeSiswaNama} (${safeSiswaKelas})</span>
    </div>
`
    : ''

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Struk Transaksi - ${safeRefId}</title>
  <style>
    @page { margin: 6mm auto; size: 80mm auto; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    @media print {
      body { margin: 0 auto; padding: 2mm 0; background: #fff; }
    }
    body {
      font-family: 'Courier New', Courier, monospace, sans-serif;
      font-size: 11px;
      line-height: 1.4;
      color: #000;
      background: #fff;
      width: 72mm;
      max-width: 100%;
      margin: 0 auto;
      padding: 2mm 0;
      overflow-wrap: anywhere;
    }
    .header { text-align: center; padding-bottom: 8px; border-bottom: 1px dashed #000; }
    .store-name { font-size: 14px; font-weight: bold; text-transform: uppercase; letter-spacing: 0.5px; }
    .sub-title { font-size: 9px; color: #333; margin-top: 2px; font-weight: bold; text-transform: uppercase; }
    .ref-label { font-size: 8px; color: #666; margin-top: 4px; }
    .ref-badge { display: inline-block; margin-top: 4px; padding: 2px 8px; font-size: 11px; font-weight: bold; border: 1px solid #000; border-radius: 4px; background: #f8fafc; word-break: break-all; }
    .info-section { padding: 8px 0; border-bottom: 1px dashed #000; font-size: 11px; }
    .info-row { display: flex; justify-content: space-between; gap: 6px; margin-bottom: 3px; }
    .info-label { color: #444; }
    .info-value { font-weight: bold; text-align: right; }
    .student-box { border: 1px solid #000; border-radius: 4px; padding: 6px 8px; margin: 8px 0; background: #fafafa; }
    .student-title { font-size: 9px; color: #555; text-transform: uppercase; font-weight: bold; margin-bottom: 2px; }
    .order-section { padding: 8px 0; }
    .order-title { font-size: 10px; font-weight: bold; text-transform: uppercase; margin-bottom: 4px; }
    .items-table { width: 100%; border-collapse: collapse; font-size: 11px; }
    .items-table td { padding: 3px 0; vertical-align: top; overflow-wrap: anywhere; word-break: break-word; }
    .item-qty { font-weight: bold; width: 28px; }
    .item-price { font-weight: bold; }
    .item-empty { padding: 6px 0; color: #444; font-style: italic; }
    .text-right { text-align: right; white-space: nowrap; }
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
    <div class="store-name">${safeStoreName}</div>
    <div class="sub-title">${safeTitle}</div>
    <div>
      <div class="ref-label">NO. REFERENSI TRANSAKSI:</div>
      <div class="ref-badge">${safeRefId}</div>
    </div>
  </div>

  <div class="info-section">
    <div class="info-row">
      <span class="info-label">Waktu:</span>
      <span class="info-value">${safeWaktu}</span>
    </div>
    ${inlineStudentRowHtml}
    <div class="info-row">
      <span class="info-label">Lokasi / Titik:</span>
      <span class="info-value">${safeTitik}</span>
    </div>
    <div class="info-row">
      <span class="info-label">Petugas:</span>
      <span class="info-value">${safePetugas}</span>
    </div>
  </div>

  ${studentInfoHtml}

  <div class="order-section">
    <div class="order-title">${hasItems ? 'Daftar Pesanan:' : 'Rincian Transaksi:'}</div>
    <table class="items-table">
      ${itemsBodyHtml}
    </table>
  </div>

  <div class="total-box">
    <div class="total-row">
      <span>${safeTotalLabel}</span>
      <span>${escapeHtml(totalSign)} ${escapeHtml(formatRupiah(nominal))}</span>
    </div>
    <div class="balance-row">
      <span>${safeSaldoLabel}</span>
      <span style="font-weight: bold;">${escapeHtml(formatRupiah(saldoSetelah))}</span>
    </div>
  </div>

  <div class="footer">
    <p>${safeFooterNote}</p>
    <p class="footer-brand">*** ${safeStoreName} ***</p>
  </div>
</body>
</html>`
}
