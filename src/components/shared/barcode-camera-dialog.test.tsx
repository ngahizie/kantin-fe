import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page, userEvent } from 'vitest/browser'
import { BarcodeCameraDialog } from './barcode-camera-dialog'

const mockState = vi.hoisted(() => ({
  possibleFormats: [] as number[],
  hints: new Map<number, unknown>(),
  stop: vi.fn(),
  decodeFromImageUrl: vi.fn().mockRejectedValue(new Error('not found')),
  decodeBarcodeFromImageBlob: vi.fn<() => Promise<string | null>>().mockResolvedValue(null),
  triggerResult: null as null | ((code: string, format?: number) => void),
}))

vi.mock('@/lib/barcode-wasm', () => ({
  ensureWasmScannerReady: vi.fn().mockResolvedValue(false),
  decodeBarcodeFromVideoFrame: vi.fn().mockResolvedValue(null),
  decodeBarcodeFromImageBlob: () => mockState.decodeBarcodeFromImageBlob(),
}))

vi.mock('@zxing/browser', () => ({
  BarcodeFormat: {
    AZTEC: 0,
    CODABAR: 1,
    CODE_39: 2,
    CODE_93: 3,
    CODE_128: 4,
    DATA_MATRIX: 5,
    EAN_8: 6,
    EAN_13: 7,
    ITF: 8,
    MAXICODE: 9,
    PDF_417: 10,
    QR_CODE: 11,
    UPC_A: 14,
    UPC_E: 15,
    MICRO_QR_CODE: 17,
  },
  BrowserCodeReader: {
    listVideoInputDevices: vi.fn().mockResolvedValue([
      { deviceId: 'cam-1', kind: 'videoinput', label: 'Kamera Belakang', groupId: 'g1' },
    ]),
  },
  BrowserMultiFormatReader: class MockLinearReader {
    hints = mockState.hints
    constructor(hints?: Map<number, unknown>) {
      if (hints) {
        hints.forEach((value, key) => {
          mockState.hints.set(key, value)
        })
        this.hints = hints
      }
    }
    set possibleFormats(formats: number[]) {
      mockState.possibleFormats = formats
    }
    decodeFromImageUrl(url: string) {
      return mockState.decodeFromImageUrl(url)
    }
    async decodeFromConstraints(
      _constraints: MediaStreamConstraints,
      _video: HTMLVideoElement,
      callback: (
        result: { getText: () => string; getBarcodeFormat?: () => number } | undefined,
        err: unknown,
        controls: { stop: () => void }
      ) => void
    ) {
      const controls = { stop: mockState.stop }
      mockState.triggerResult = (code: string, format?: number) => {
        callback(
          {
            getText: () => code,
            getBarcodeFormat: format !== undefined ? () => format : undefined,
          },
          undefined,
          controls
        )
      }
      return controls
    }
  },
}))

describe('BarcodeCameraDialog — Prioritas Barcode Batang (1D) & Scan dari Foto', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockState.possibleFormats = []
    mockState.hints.clear()
    mockState.decodeFromImageUrl.mockReset()
    mockState.decodeFromImageUrl.mockRejectedValue(new Error('not found'))
    mockState.decodeBarcodeFromImageBlob.mockReset()
    mockState.decodeBarcodeFromImageBlob.mockResolvedValue(null)
    mockState.triggerResult = null
  })

  it('membatasi format ke barcode batang (1D), mengaktifkan TRY_HARDER, dan mengabaikan QR code', async () => {
    const onDetected = vi.fn()
    const onOpenChange = vi.fn()

    await render(
      <BarcodeCameraDialog
        open
        onOpenChange={onOpenChange}
        onDetected={onDetected}
        continuous={false}
      />
    )

    await vi.waitFor(() => {
      expect(mockState.triggerResult).not.toBeNull()
    })

    // Format 1D terpasang; QR & format 2D tidak disertakan
    expect(mockState.possibleFormats).toEqual([7, 6, 14, 15, 4, 2, 3, 8, 1])
    expect(mockState.possibleFormats).not.toContain(11) // QR_CODE
    expect(mockState.possibleFormats).not.toContain(17) // MICRO_QR_CODE
    expect(mockState.possibleFormats).not.toContain(5) // DATA_MATRIX
    expect(mockState.hints.get(3)).toBe(true) // TRY_HARDER

    // QR code BPOM harus diabaikan & dialog tetap terbuka
    mockState.triggerResult?.('https://cekbpom.pom.go.id/detail/12345', 11)
    expect(onDetected).not.toHaveBeenCalled()
    expect(onOpenChange).not.toHaveBeenCalledWith(false)

    // Barcode batang EAN-13 diterima
    mockState.triggerResult?.('8991002125025', 7)
    expect(onDetected).toHaveBeenCalledTimes(1)
    expect(onDetected).toHaveBeenCalledWith('8991002125025')
    expect(mockState.stop).toHaveBeenCalledOnce()
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('menampilkan tombol Scan dari Foto untuk upload gambar barcode batang dan menampilkan pesan jika tidak terbaca', async () => {
    const onDetected = vi.fn()
    const onOpenChange = vi.fn()
    mockState.decodeBarcodeFromImageBlob
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce('8991002125025')

    await render(
      <BarcodeCameraDialog
        open
        onOpenChange={onOpenChange}
        onDetected={onDetected}
        continuous={false}
      />
    )

    await expect
      .element(page.getByTestId('btn-barcode-scan-photo'))
      .toBeInTheDocument()

    const fileInput = page.getByTestId('input-barcode-photo-upload')
    const blurryFile = new File(['blur'], 'buram.png', { type: 'image/png' })
    await userEvent.upload(fileInput, blurryFile)

    await expect
      .element(page.getByText(/Barcode batang pada foto belum terbaca/i))
      .toBeInTheDocument()
    expect(onDetected).not.toHaveBeenCalled()

    const clearFile = new File(['ok'], 'barcode.png', { type: 'image/png' })
    await userEvent.upload(fileInput, clearFile)

    await vi.waitFor(() => {
      expect(mockState.decodeBarcodeFromImageBlob).toHaveBeenCalledTimes(2)
      expect(onDetected).toHaveBeenCalledWith('8991002125025')
    })
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })
})
