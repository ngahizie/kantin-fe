import { describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { userEvent } from 'vitest/browser'
import { ExportButton } from './export-button'

describe('ExportButton', () => {
  it('menampilkan satu tombol Ekspor dan membuka dialog pilihan Excel dan PDF', async () => {
    const onExportExcel = vi.fn()
    const onExportPdf = vi.fn()

    const { getByRole, getByTestId, getByText } = await render(
      <ExportButton onExportExcel={onExportExcel} onExportPdf={onExportPdf} />
    )

    const trigger = getByRole('button', { name: /Ekspor/i })
    await expect.element(trigger).toBeInTheDocument()
    await expect.element(trigger).toBeEnabled()
    await expect.element(trigger).toHaveClass('border', 'bg-background')
    await expect.element(trigger).not.toHaveClass('bg-primary')

    await userEvent.click(trigger)

    await expect
      .element(getByRole('heading', { name: 'Pilih Format Ekspor' }))
      .toBeInTheDocument()
    await expect.element(getByText('Excel', { exact: true })).toBeInTheDocument()
    await expect.element(getByText('PDF', { exact: true })).toBeInTheDocument()
    await expect.element(getByText('Spreadsheet Excel')).not.toBeInTheDocument()
    await expect.element(getByText('Dokumen PDF')).not.toBeInTheDocument()

    await userEvent.click(getByTestId('btn-export-excel-option'))
    expect(onExportExcel).toHaveBeenCalledOnce()
    expect(onExportPdf).not.toHaveBeenCalled()
    await expect
      .element(getByRole('heading', { name: 'Pilih Format Ekspor' }))
      .not.toBeInTheDocument()
  })

  it('menonaktifkan tombol saat disabled, isLoading, atau tidak ada handler ekspor', async () => {
    const { getByTestId, rerender } = await render(
      <ExportButton
        onExportExcel={vi.fn()}
        onExportPdf={vi.fn()}
        disabled
        data-testid='btn-test-export'
      />
    )

    await expect.element(getByTestId('btn-test-export')).toBeDisabled()

    await rerender(
      <ExportButton
        onExportExcel={vi.fn()}
        onExportPdf={vi.fn()}
        isLoading
        data-testid='btn-test-export'
      />
    )
    await expect.element(getByTestId('btn-test-export')).toBeDisabled()

    await rerender(<ExportButton data-testid='btn-test-export' />)
    await expect.element(getByTestId('btn-test-export')).toBeDisabled()
  })

  it('dapat membuka menu lewat hover atau klik dan menutup saat Escape ditekan tanpa memanggil handler', async () => {
    const onExportExcel = vi.fn()
    const onExportPdf = vi.fn()

    const { getByRole, getByText } = await render(
      <ExportButton onExportExcel={onExportExcel} onExportPdf={onExportPdf} />
    )

    const trigger = getByRole('button', { name: /Ekspor/i })
    await userEvent.hover(trigger)
    await expect.element(getByText('Pilih Format Ekspor')).toBeInTheDocument()

    await userEvent.keyboard('{Escape}')
    expect(onExportExcel).not.toHaveBeenCalled()
    expect(onExportPdf).not.toHaveBeenCalled()
    await expect.element(getByText('Pilih Format Ekspor')).not.toBeInTheDocument()
  })
})
