/**
 * Utility Ekspor Data ke Format Dokumen PDF (.pdf)
 * Modul Laporan SKOOLIA Kantin Cashless
 *
 * Menggunakan library 'jspdf' dan 'jspdf-autotable' untuk menghasilkan
 * dokumen laporan resmi berformat A4 dengan kop sekolah/kantin, tabel rapi,
 * auto-alignment (angka di kanan, kode di tengah), dan penomoran halaman otomatis.
 */

import { jsPDF } from 'jspdf'
import autoTable, { type UserOptions } from 'jspdf-autotable'
import { getSchoolProfile, stripKantinSkoolia, SCHOOL_LOGO_BASE64 } from './export-helpers'

export { stripKantinSkoolia } from './export-helpers'

export interface PdfColumn<T = Record<string, unknown>> {
  header: string
  key?: keyof T | string
  formatter?: (val: unknown, row: T, rowIndex: number) => string | number | boolean | null | undefined
  align?: 'left' | 'center' | 'right'
}

export interface PdfTableSection<T = Record<string, unknown>> {
  sectionTitle?: string
  columns: PdfColumn<T>[]
  data: T[]
  summaryRow?: Record<string, string | number | null | undefined>
}

interface ExportTablePdfOptions<T = Record<string, unknown>> {
  filename: string
  title?: string
  subtitle?: string
  schoolName?: string
  schoolAddress?: string
  schoolLogoBase64?: string
  metadata?: Record<string, string | number | undefined | null>
  columns: PdfColumn<T>[]
  data: T[]
  summaryRow?: Record<string, string | number | null | undefined>
  orientation?: 'portrait' | 'landscape'
}

interface MultiSectionPdfExportOptions {
  filename: string
  title?: string
  subtitle?: string
  schoolName?: string
  schoolAddress?: string
  schoolLogoBase64?: string
  metadata?: Record<string, string | number | undefined | null>
  sections: PdfTableSection[]
  orientation?: 'portrait' | 'landscape'
}

/**
 * Membersihkan nama file dari karakter ilegal dan memastikan ekstensi .pdf
 */
export function sanitizePdfFilename(filename: string): string {
  const clean = filename.replace(/[\\/:*?"<>|]/g, '_').trim()
  return clean.toLowerCase().endsWith('.pdf') ? clean : `${clean}.pdf`
}

/**
 * Mendeteksi perataan teks kolom berdasarkan nama atau kunci kolom
 */
function resolveColumnAlignment<T>(col: PdfColumn<T>): 'left' | 'center' | 'right' {
  if (col.align) return col.align

  const str = `${col.header} ${String(col.key || '')}`.toLowerCase()

  if (
    str.includes('rp') ||
    str.includes('harga') ||
    str.includes('modal') ||
    str.includes('total') ||
    str.includes('hpp') ||
    str.includes('laba') ||
    str.includes('untung') ||
    str.includes('qty') ||
    str.includes('jumlah') ||
    str.includes('saldo') ||
    str.includes('nominal') ||
    str.includes('margin') ||
    str.includes('bruto') ||
    str.includes('void') ||
    str.includes('selisih') ||
    str.includes('fisik') ||
    str.includes('sistem')
  ) {
    return 'right'
  }

  if (
    str === 'no' ||
    str === 'id' ||
    str.includes('kode') ||
    str.includes('status') ||
    str.includes('tipe') ||
    str.includes('waktu') ||
    str.includes('tanggal') ||
    str.includes('kelas')
  ) {
    return 'center'
  }

  return 'left'
}

const PDF_MARGIN_X = 14
const PDF_LOGO_OFFSET_RIGHT = 26
const PDF_LOGO_GAP = 4
const PDF_META_LINE_HEIGHT = 4
const PDF_META_ROW_GAP = 0.5

/**
 * Membungkus teks agar muat di dalam `maxWidth` lalu menggambarnya per baris.
 * Mengembalikan koordinat Y berikutnya setelah seluruh baris digambar.
 */
export function tulisTeksTerbungkus(
  doc: jsPDF,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number
): number {
  const safeMaxWidth = Math.max(maxWidth, 10)
  const raw = String(text ?? '')
  if (!raw.trim()) {
    return y + lineHeight
  }
  const lines = doc.splitTextToSize(raw, safeMaxWidth) as string[]
  const safeLines = Array.isArray(lines) && lines.length > 0 ? lines : [raw]
  safeLines.forEach((line, idx) => {
    doc.text(line, x, y + idx * lineHeight)
  })
  return y + safeLines.length * lineHeight
}

/**
 * Menggambar satu entri metadata `label: value` terbungkus di dalam batas `maxWidth`
 * dan mengembalikan total tinggi vertikal (termasuk jarak antar baris).
 */
function drawMetadataEntry(
  doc: jsPDF,
  key: string,
  value: string | number | undefined | null,
  x: number,
  y: number,
  maxWidth: number
): number {
  doc.setFont('helvetica', 'bold')
  doc.setTextColor(18, 52, 99) // Navy
  const label = `${key}: `
  const labelWidth = doc.getTextWidth(label)
  const valueStr = String(value ?? '')

  if (maxWidth - labelWidth < 22) {
    let nextY = tulisTeksTerbungkus(
      doc,
      label.trimEnd(),
      x,
      y,
      maxWidth,
      PDF_META_LINE_HEIGHT
    )
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(15, 23, 42)
    nextY = tulisTeksTerbungkus(
      doc,
      valueStr,
      x,
      nextY,
      maxWidth,
      PDF_META_LINE_HEIGHT
    )
    return nextY - y + PDF_META_ROW_GAP
  }

  doc.text(label, x, y)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(15, 23, 42)
  const nextY = tulisTeksTerbungkus(
    doc,
    valueStr,
    x + labelWidth,
    y,
    maxWidth - labelWidth,
    PDF_META_LINE_HEIGHT
  )
  return nextY - y + PDF_META_ROW_GAP
}

/**
 * Menggambar Kop Resmi dan Informasi Metadata sesuai template Navy #123463
 */
function drawHeaderAndMetadata(
  doc: jsPDF,
  title?: string,
  subtitle?: string,
  metadata?: Record<string, string | number | undefined | null>,
  customSchoolName?: string,
  customSchoolAddress?: string,
  customSchoolLogoBase64?: string
): number {
  const pageWidth = doc.internal.pageSize.getWidth()
  const headerMaxWidth =
    pageWidth - PDF_MARGIN_X - PDF_LOGO_OFFSET_RIGHT - PDF_LOGO_GAP
  let y = 14
  const profile = getSchoolProfile()

  const rawTitle = title || 'LAPORAN KANTIN'
  const finalTitle = (stripKantinSkoolia(rawTitle) || 'LAPORAN KANTIN').toUpperCase()
  const finalSchool = (customSchoolName || profile.name).toUpperCase()
  const finalAddress = stripKantinSkoolia(customSchoolAddress || subtitle || profile.address)
  const finalLogo =
    customSchoolLogoBase64 || profile.logoBase64 || SCHOOL_LOGO_BASE64

  // Baris 1: Judul Laporan (Navy #123463)
  try {
    doc.addImage(finalLogo, 'PNG', pageWidth - PDF_LOGO_OFFSET_RIGHT, 8, 14, 14)
  } catch (_e) {
    // Abaikan jika tidak didukung di lingkungan uji
  }

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(14)
  doc.setTextColor(18, 52, 99) // Navy #123463
  y = tulisTeksTerbungkus(doc, finalTitle, PDF_MARGIN_X, y, headerMaxWidth, 6)

  // Baris 2: Nama Sekolah (Navy #123463)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11)
  doc.setTextColor(18, 52, 99)
  y = tulisTeksTerbungkus(doc, finalSchool, PDF_MARGIN_X, y, headerMaxWidth, 5)

  // Baris 3: Alamat Sekolah / Subjudul
  if (finalAddress.trim()) {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8.5)
    doc.setTextColor(100, 116, 139) // Slate-500
    y = tulisTeksTerbungkus(doc, finalAddress, PDF_MARGIN_X, y, headerMaxWidth, 4) + 2
  } else {
    y = Math.max(y + 2, 25)
  }

  // Garis Pemisah Kop (Separator line)
  doc.setDrawColor(203, 213, 225) // Slate-300
  doc.setLineWidth(0.4)
  doc.line(PDF_MARGIN_X, y, pageWidth - PDF_MARGIN_X, y)
  y += 5

  // Metadata / Parameter Laporan
  if (metadata && Object.keys(metadata).length > 0) {
    const entries = Object.entries(metadata).filter(
      ([, val]) => val !== undefined && val !== null && val !== ''
    )

    if (entries.length > 0) {
      doc.setFontSize(8)
      const col1X = PDF_MARGIN_X
      const col2X = pageWidth / 2 + 5
      const colGap = 6
      const isTwoColumn = entries.length > 2 && pageWidth > 180
      const col1MaxWidth = isTwoColumn
        ? col2X - colGap - col1X
        : pageWidth - PDF_MARGIN_X * 2
      const col2MaxWidth = pageWidth - PDF_MARGIN_X - col2X

      let metaY = y
      if (isTwoColumn) {
        const half = Math.ceil(entries.length / 2)
        for (let row = 0; row < half; row++) {
          const [leftKey, leftVal] = entries[row]
          const leftHeight = drawMetadataEntry(
            doc,
            leftKey,
            leftVal,
            col1X,
            metaY,
            col1MaxWidth
          )
          let rightHeight = 0
          if (row + half < entries.length) {
            const [rightKey, rightVal] = entries[row + half]
            rightHeight = drawMetadataEntry(
              doc,
              rightKey,
              rightVal,
              col2X,
              metaY,
              col2MaxWidth
            )
          }
          metaY += Math.max(leftHeight, rightHeight)
        }
      } else {
        for (const [key, value] of entries) {
          metaY += drawMetadataEntry(doc, key, value, col1X, metaY, col1MaxWidth)
        }
      }

      y = metaY + 4
    }
  }

  return y
}

/**
 * Menambahkan Footer Halaman pada Seluruh Halaman Dokumen
 */
function attachFooters(doc: jsPDF) {
  const totalPages = doc.getNumberOfPages()
  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()

  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i)

    // Garis Atas Footer
    doc.setDrawColor(226, 232, 240) // Slate-200
    doc.setLineWidth(0.3)
    doc.line(14, pageHeight - 11, pageWidth - 14, pageHeight - 11)

    // Teks Footer Kiri
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.5)
    doc.setTextColor(148, 163, 184) // Slate-400
    doc.text(
      'Dokumen ini dicetak otomatis oleh Sistem Kasir & Keuangan Sekolah',
      14,
      pageHeight - 6.5
    )

    // Penomoran Halaman Kanan
    const pageStr = `Halaman ${i} dari ${totalPages}`
    const pageStrWidth = doc.getTextWidth(pageStr)
    doc.text(pageStr, pageWidth - 14 - pageStrWidth, pageHeight - 6.5)
  }
}

/**
 * Mengonversi baris data objek ke baris string untuk autoTable
 */
function formatTableRows<T>(columns: PdfColumn<T>[], data: T[]): string[][] {
  return data.map((item, rowIdx) => {
    return columns.map((col) => {
      let val: unknown = undefined
      if (col.key) {
        val = (item as Record<string, unknown>)[col.key as string]
      }
      if (col.formatter) {
        val = col.formatter(val, item, rowIdx)
      }
      const isNoCol =
        col.header.toLowerCase() === 'no' ||
        col.header.toLowerCase() === 'no.' ||
        col.key === 'no'
      if (isNoCol && (val === undefined || val === null || val === '')) {
        return String(rowIdx + 1)
      }
      if (val === undefined || val === null) {
        return '-'
      }
      return String(val)
    })
  })
}

/**
 * Memicu pengunduhan file PDF di browser dan mengembalikan instance doc & buffer
 */
function finalizePdfDownload(doc: jsPDF, filename: string) {
  const cleanFilename = sanitizePdfFilename(filename)
  let buffer: ArrayBuffer | undefined

  try {
    buffer = doc.output('arraybuffer')
  } catch {
    // fallback jika environment tidak mendukung
  }

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    try {
      doc.save(cleanFilename)
    } catch {
      // Menangani lingkungan mock atau test browser
    }
  }

  return {
    doc,
    filename: cleanFilename,
    buffer,
  }
}

/**
 * Mengekspor satu tabel data ke dokumen PDF (.pdf)
 */
export function exportTableToPdf<T = Record<string, unknown>>(options: ExportTablePdfOptions<T>) {
  // Jika orientasi tidak diset eksplisit, pilih landscape otomatis jika kolom > 6
  const orientation =
    options.orientation || (options.columns.length > 6 ? 'landscape' : 'portrait')

  const doc = new jsPDF({
    orientation,
    unit: 'mm',
    format: 'a4',
  })

  // Kop dan Metadata
  const startY = drawHeaderAndMetadata(
    doc,
    options.title,
    options.subtitle,
    options.metadata,
    options.schoolName,
    options.schoolAddress,
    options.schoolLogoBase64
  )

  // Styling Perataan Kolom
  const columnStyles: Record<number, { halign: 'left' | 'center' | 'right' }> = {}
  options.columns.forEach((col, idx) => {
    columnStyles[idx] = { halign: resolveColumnAlignment(col) }
  })

  const headers = [options.columns.map((c) => c.header)]
  const rows = formatTableRows(options.columns, options.data)

  let foot: string[][] | undefined = undefined
  if (options.summaryRow) {
    foot = [
      options.columns.map((col) => {
        const isNoCol =
          col.header.toLowerCase() === 'no' ||
          col.header.toLowerCase() === 'no.' ||
          col.key === 'no'
        if (isNoCol) return ''
        const val =
          col.key && options.summaryRow?.[col.key as string] !== undefined
            ? options.summaryRow[col.key as string]
            : options.summaryRow?.[col.header] !== undefined
              ? options.summaryRow[col.header]
              : ''
        return val !== null && val !== undefined && val !== '' ? String(val) : ''
      }),
    ]
  }

  const autoTableConfig: UserOptions = {
    startY: startY + 2,
    head: headers,
    body: rows,
    foot,
    theme: 'grid',
    headStyles: {
      fillColor: [18, 52, 99], // Navy #123463
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8,
      halign: 'center',
      valign: 'middle',
    },
    footStyles: {
      fillColor: [34, 85, 155], // #22559B Royal Navy
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8,
      valign: 'middle',
    },
    bodyStyles: {
      fontSize: 8,
      textColor: [30, 41, 59],
      valign: 'middle',
    },
    alternateRowStyles: {
      fillColor: [240, 244, 251], // Blue light #F0F4FB
    },
    columnStyles,
    margin: { left: 14, right: 14, bottom: 18 },
  }

  autoTable(doc, autoTableConfig)

  // Tambahkan Footer Halaman
  attachFooters(doc)

  return finalizePdfDownload(doc, options.filename)
}

/**
 * Mengekspor beberapa bagian / tabel sekaligus ke dalam satu dokumen PDF (.pdf)
 */
export function exportMultiSectionPdf(options: MultiSectionPdfExportOptions) {
  // Cek apakah ada tabel dengan kolom > 6 untuk default orientasi
  const maxCols = Math.max(0, ...options.sections.map((s) => s.columns.length))
  const orientation =
    options.orientation || (maxCols > 6 ? 'landscape' : 'portrait')

  const doc = new jsPDF({
    orientation,
    unit: 'mm',
    format: 'a4',
  })

  // Kop dan Metadata Utama
  let currentY = drawHeaderAndMetadata(
    doc,
    options.title,
    options.subtitle,
    options.metadata,
    options.schoolName,
    options.schoolAddress,
    options.schoolLogoBase64
  )

  const pageHeight = doc.internal.pageSize.getHeight()

  // Gambar Setiap Section Tabel
  options.sections.forEach((section, sIdx) => {
    // Jika sisa halaman terlalu sedikit (< 40mm), buat halaman baru
    if (sIdx > 0 && currentY > pageHeight - 40) {
      doc.addPage()
      currentY = 16
    }

    // Judul Bagian / Section Title
    if (section.sectionTitle) {
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(9.5)
      doc.setTextColor(18, 52, 99) // Navy #123463
      currentY =
        tulisTeksTerbungkus(
          doc,
          section.sectionTitle,
          PDF_MARGIN_X,
          currentY + 4,
          doc.internal.pageSize.getWidth() - PDF_MARGIN_X * 2,
          4.2
        ) + 0.8
    }

    const columnStyles: Record<number, { halign: 'left' | 'center' | 'right' }> = {}
    section.columns.forEach((col, idx) => {
      columnStyles[idx] = { halign: resolveColumnAlignment(col) }
    })

    const headers = [section.columns.map((c) => c.header)]
    const rows = formatTableRows(section.columns, section.data)

    let foot: string[][] | undefined = undefined
    if (section.summaryRow) {
      foot = [
        section.columns.map((col) => {
          const isNoCol =
            col.header.toLowerCase() === 'no' ||
            col.header.toLowerCase() === 'no.' ||
            col.key === 'no'
          if (isNoCol) return ''
          const val =
            col.key && section.summaryRow?.[col.key as string] !== undefined
              ? section.summaryRow[col.key as string]
              : section.summaryRow?.[col.header] !== undefined
                ? section.summaryRow[col.header]
                : ''
          return val !== null && val !== undefined && val !== '' ? String(val) : ''
        }),
      ]
    }

    const autoTableConfig: UserOptions = {
      startY: currentY,
      head: headers,
      body: rows,
      foot,
      theme: 'grid',
      headStyles: {
        fillColor: [18, 52, 99], // Navy #123463
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 8,
        halign: 'center',
        valign: 'middle',
      },
      footStyles: {
        fillColor: [34, 85, 155], // #22559B Royal Navy
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 8,
        valign: 'middle',
      },
      bodyStyles: {
        fontSize: 8,
        textColor: [30, 41, 59],
        valign: 'middle',
      },
      alternateRowStyles: {
        fillColor: [240, 244, 251], // Blue light #F0F4FB
      },
      columnStyles,
      margin: { left: 14, right: 14, bottom: 18 },
    }

    autoTable(doc, autoTableConfig)

    // Dapatkan posisi akhir tabel
    const lastTable = (doc as jsPDF & { lastAutoTable?: { finalY?: number } }).lastAutoTable
    if (lastTable && lastTable.finalY) {
      currentY = lastTable.finalY + 8
    } else {
      currentY += 20
    }
  })

  // Tambahkan Footer Halaman
  attachFooters(doc)

  return finalizePdfDownload(doc, options.filename)
}
