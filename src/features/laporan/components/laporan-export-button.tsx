import { ExportButton, type ExportButtonProps } from '@/components/export-button'

interface LaporanExportButtonProps extends ExportButtonProps {
  onExportExcel: () => void | Promise<void>
  onExportPdf: () => void | Promise<void>
}

/**
 * Wrapper tombol ekspor khusus halaman Laporan.
 * Sengaja tidak menimpa `buttonVariant` agar mengikuti default `outline` pada `ExportButton`
 * (aksi sekunder yang seragam di seluruh halaman, Issue #321).
 */
export function LaporanExportButton({
  'data-testid': dataTestId = 'btn-laporan-export',
  ...props
}: LaporanExportButtonProps) {
  return <ExportButton data-testid={dataTestId} {...props} />
}
