import { ExportButton, type ExportButtonProps } from '@/components/export-button'

interface LaporanExportButtonProps extends ExportButtonProps {
  onExportExcel: () => void | Promise<void>
  onExportPdf: () => void | Promise<void>
}

export function LaporanExportButton({
  buttonVariant = 'default',
  'data-testid': dataTestId = 'btn-laporan-export',
  ...props
}: LaporanExportButtonProps) {
  return (
    <ExportButton
      buttonVariant={buttonVariant}
      data-testid={dataTestId}
      {...props}
    />
  )
}
