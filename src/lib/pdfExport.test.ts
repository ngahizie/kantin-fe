import { describe, expect, it } from 'vitest'
import { jsPDF } from 'jspdf'
import {
  exportTableToPdf,
  exportMultiSectionPdf,
  sanitizePdfFilename,
  stripKantinSkoolia,
  tulisTeksTerbungkus,
} from './pdfExport'
import { formatRupiah } from './formatters'

function extractPdfTextOps(doc: jsPDF) {
  const pages = (doc.internal as unknown as { pages: Array<string[] | undefined> }).pages
  const entries = pages[1] ?? []
  const PT_TO_MM = 25.4 / 72
  const ops: Array<{ text: string; x: number; width: number }> = []

  for (const chunk of entries) {
    if (typeof chunk !== 'string') continue
    const tfMatch = /\/F(\d+)\s+([\d.]+)\s+Tf/.exec(chunk)
    const tdMatch = /([\d.]+)\s+([\d.]+)\s+Td/.exec(chunk)
    const tjMatch = /\(([\s\S]*?)\)\s+Tj/.exec(chunk)
    if (!tdMatch || !tjMatch) continue

    const fontStyle = tfMatch?.[1] === '2' ? 'bold' : 'normal'
    const fontSize = tfMatch ? Number(tfMatch[2]) : 10
    const rawText = tjMatch[1].replace(/\\([()\\])/g, '$1')
    doc.setFont('helvetica', fontStyle)
    doc.setFontSize(fontSize)

    ops.push({
      text: rawText,
      x: Number(tdMatch[1]) * PT_TO_MM,
      width: doc.getTextWidth(rawText),
    })
  }

  return ops
}

describe('pdfExport utility', () => {
  it('berhasil membersihkan nama file dan memastikan ekstensi .pdf', () => {
    expect(sanitizePdfFilename('Laporan Penjualan')).toBe('Laporan Penjualan.pdf')
    expect(sanitizePdfFilename('Laporan/Penjualan:Harian*.pdf')).toBe('Laporan_Penjualan_Harian_.pdf')
    expect(sanitizePdfFilename('laporan.PDF')).toBe('laporan.PDF')
  })

  it('berhasil memformat dan mengekspor single table ke dokumen PDF', () => {
    const data = [
      { id: 1, nama: 'Nasi Kuning Komplit', harga: 15000, qty: 10, total: 150000 },
      { id: 2, nama: 'Es Teh Manis', harga: 4000, qty: 25, total: 100000 },
    ]

    const result = exportTableToPdf({
      filename: 'laporan-penjualan-test',
      title: 'Laporan Penjualan Harian Kantin',
      subtitle: 'Kantin Utama SKOOLIA',
      metadata: {
        'Tanggal Cetak': '2026-10-27',
        'Petugas Jaga': 'Budi Santoso',
        'Total Omzet': 'Rp 250.000',
      },
      columns: [
        { header: 'No', key: 'id' },
        { header: 'Menu Makanan/Minuman', key: 'nama' },
        {
          header: 'Harga Satuan',
          key: 'harga',
          formatter: (v) => formatRupiah(Number(v)),
        },
        { header: 'Qty Terjual', key: 'qty' },
        {
          header: 'Total Penjualan',
          key: 'total',
          formatter: (v) => formatRupiah(Number(v)),
        },
      ],
      data,
    })

    expect(result).toBeDefined()
    expect(result.filename).toBe('laporan-penjualan-test.pdf')
    expect(result.doc).toBeDefined()
    expect(result.doc.getNumberOfPages()).toBeGreaterThanOrEqual(1)
    expect(result.buffer).toBeDefined()
    expect(result.buffer?.byteLength).toBeGreaterThan(0)
  })

  it('berhasil mengekspor multi section ke dalam satu dokumen PDF', () => {
    const result = exportMultiSectionPdf({
      filename: 'laporan-multi-section',
      title: 'LAPORAN REKONSILIASI LENGKAP',
      subtitle: 'Periode Oktober 2026',
      metadata: {
        'Tanggal': '2026-10-27',
        'Status': 'Seimbang (Balance)',
      },
      sections: [
        {
          sectionTitle: 'Bagian 1: Ringkasan Pos Keuangan',
          columns: [
            { header: 'Pos Transaksi', key: 'pos' },
            { header: 'Total Nominal', key: 'nominal' },
          ],
          data: [
            { pos: 'Top-up Masuk', nominal: 'Rp 500.000' },
            { pos: 'Penjualan Bersih', nominal: 'Rp 350.000' },
          ],
        },
        {
          sectionTitle: 'Bagian 2: Rincian Sesi Kasir',
          columns: [
            { header: 'ID Sesi', key: 'id' },
            { header: 'Titik Kasir', key: 'kasir' },
            { header: 'Petugas', key: 'petugas' },
            { header: 'Total Fisik', key: 'fisik' },
          ],
          data: [
            { id: 'S-01', kasir: 'Kasir Utama', petugas: 'Ani', fisik: 'Rp 350.000' },
          ],
        },
      ],
    })

    expect(result).toBeDefined()
    expect(result.filename).toBe('laporan-multi-section.pdf')
    expect(result.doc).toBeDefined()
    expect(result.doc.getNumberOfPages()).toBeGreaterThanOrEqual(1)
    expect(result.buffer).toBeDefined()
    expect(result.buffer?.byteLength).toBeGreaterThan(0)
  })

  it('menangani data kosong dengan aman dan tetap mencetak struktur tabel', () => {
    const result = exportTableToPdf({
      filename: 'laporan-kosong',
      title: 'Laporan Data Kosong',
      columns: [
        { header: 'Kolom 1', key: 'col1' },
        { header: 'Kolom 2', key: 'col2' },
      ],
      data: [],
    })

    expect(result).toBeDefined()
    expect(result.filename).toBe('laporan-kosong.pdf')
    expect(result.doc.getNumberOfPages()).toBe(1)
    expect(result.buffer?.byteLength).toBeGreaterThan(0)
  })

  it('menghapus embel-embel Kantin Skoolia secara otomatis pada judul PDF', () => {
    expect(stripKantinSkoolia('LAPORAN ANALISIS LABA KOTOR KANTIN SKOOLIA')).toBe(
      'LAPORAN ANALISIS LABA KOTOR'
    )
    expect(stripKantinSkoolia('REKAPITULASI & SETORAN KAS TU KANTIN SKOOLIA')).toBe(
      'REKAPITULASI & SETORAN KAS TU'
    )
    expect(stripKantinSkoolia('Audit Akuntabilitas Dana Titipan Siswa Kantin SKOOLIA')).toBe(
      'Audit Akuntabilitas Dana Titipan Siswa'
    )

    const result = exportTableToPdf({
      filename: 'test-strip-pdf',
      title: 'LAPORAN REKONSILIASI KANTIN SKOOLIA',
      subtitle: 'Sistem Kasir & Pembukuan Kantin SKOOLIA',
      columns: [{ header: 'No', key: 'id' }],
      data: [{ id: 1 }],
    })

    expect(result).toBeDefined()
    expect(result.doc).toBeDefined()
  })

  it('membungkus teks panjang dengan tulisTeksTerbungkus sesuai batas lebar dan mengembalikan Y berikutnya', () => {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(14)

    const nextY = tulisTeksTerbungkus(
      doc,
      'REKENING KORAN & HISTORI TRANSAKSI - MUHAMMAD ABDURRAHMAN AL-FARIZI SULAEMAN PUTRA WIJAYA',
      14,
      14,
      100,
      6
    )

    expect(nextY).toBeGreaterThanOrEqual(26)
  })

  it('membungkus judul kop, nama sekolah, alamat, dan metadata 2 kolom panjang agar tidak melewati logo atau tepi halaman', () => {
    const result = exportTableToPdf({
      filename: 'laporan-teks-panjang',
      title:
        'REKENING KORAN & HISTORI TRANSAKSI - ANANDA MUHAMMAD ABDURRAHMAN AL-FARIZI PRATAMA KUSUMAWARDHANA',
      schoolName:
        'SEKOLAH MENENGAH KEJURUAN NEGERI 1 CONTOH KABUPATEN CIANJUR JAWA BARAT INDONESIA',
      schoolAddress:
        'Jl. Raya Siliwangi Nomor 123 Kelurahan Sawah Gede Kecamatan Cianjur Kabupaten Cianjur Jawa Barat 43212',
      metadata: {
        'Nama Wali Murid': 'Haji Ahmad Syaifullah Wijaya Kusumawardhana S.Pd., M.M.',
        'Kontak Wali': '081234567890 / +6289876543210 (WhatsApp Aktif Orang Tua)',
        'Total Penjualan Akhir': 'Rp 123.456.789 (Sudah Termasuk Koreksi Bendahara)',
        'Keterangan Audit Panjang':
          'Pemeriksaan berkala seluruh sesi kasir kantin semester genap tahun ajaran 2026/2027 tanpa selisih',
      },
      columns: [
        { header: 'No', key: 'id' },
        { header: 'Keterangan', key: 'ket' },
      ],
      data: [{ id: 1, ket: 'Uji' }],
    })

    const pageWidth = result.doc.internal.pageSize.getWidth()
    expect(result.doc.getNumberOfPages()).toBeGreaterThanOrEqual(1)
    expect(result.buffer?.byteLength).toBeGreaterThan(0)

    const drawnLines = extractPdfTextOps(result.doc)
    const kopLines = drawnLines.filter(
      (l) =>
        l.text.includes('REKENING KORAN') ||
        l.text.includes('AL-FARIZI') ||
        l.text.includes('KUSUMAWARDHANA') ||
        l.text.includes('SEKOLAH MENENGAH') ||
        l.text.includes('INDONESIA') ||
        l.text.includes('Siliwangi') ||
        l.text.includes('43212')
    )
    expect(kopLines.length).toBeGreaterThan(3)
    for (const line of kopLines) {
      expect(line.x + line.width).toBeLessThanOrEqual(pageWidth - 26 - 4 + 0.5)
    }

    const col2X = pageWidth / 2 + 5
    const metaLines = drawnLines.filter(
      (l) =>
        l.text.includes('Syaifullah') ||
        l.text.includes('S.Pd.') ||
        l.text.includes('WhatsApp') ||
        l.text.includes('Aktif') ||
        l.text.includes('123.456.789') ||
        l.text.includes('Bendahara') ||
        l.text.includes('2026/2027') ||
        l.text.includes('selisih')
    )
    expect(metaLines.length).toBeGreaterThan(4)
    for (const line of metaLines) {
      if (line.x < col2X) {
        expect(line.x + line.width).toBeLessThanOrEqual(col2X - 6 + 0.5)
      } else {
        expect(line.x + line.width).toBeLessThanOrEqual(pageWidth - 14 + 0.5)
      }
    }
  })

  it('membungkus judul section panjang pada exportMultiSectionPdf agar tidak terpotong di tepi kanan', () => {
    const result = exportMultiSectionPdf({
      filename: 'multi-section-long-title',
      title: 'LAPORAN KEUANGAN',
      sections: [
        {
          sectionTitle:
            'Bagian 1: Rekapitulasi Transaksi Penjualan Harian, Pembayaran Tunai, Potongan Saldo Kartu RFID Siswa, dan Penyesuaian Selisih Kas Bendahara Periode Akhir Tahun',
          columns: [
            { header: 'Pos', key: 'pos' },
            { header: 'Nilai', key: 'nilai' },
          ],
          data: [{ pos: 'Tunai', nilai: 'Rp 100.000' }],
        },
      ],
    })

    const pageWidth = result.doc.internal.pageSize.getWidth()
    const drawnLines = extractPdfTextOps(result.doc)
    const sectionLines = drawnLines.filter(
      (l) =>
        l.text.includes('Bagian 1:') ||
        l.text.includes('Penyesuaian Selisih') ||
        l.text.includes('Periode Akhir')
    )
    expect(sectionLines.length).toBeGreaterThan(1)
    for (const line of sectionLines) {
      expect(line.x + line.width).toBeLessThanOrEqual(pageWidth - 14 + 0.5)
    }
  })
})
