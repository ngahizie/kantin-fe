import {
  prepareZXingModule,
  readBarcodes,
  type ReaderOptions,
} from 'zxing-wasm/reader'
import zxingReaderWasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url'

// Batasi ke barcode batang (1D) saja agar QR BPOM/kemasan diabaikan
const LINEAR_BARCODE_FORMATS: ReaderOptions['formats'] = [
  'EAN13',
  'EAN8',
  'Code128',
  'Code39',
  'Code93',
  'UPCA',
  'UPCE',
  'ITF',
  'Codabar',
]

const BASE_READER_OPTIONS: ReaderOptions = {
  formats: LINEAR_BARCODE_FORMATS,
  tryHarder: true,
  tryRotate: true,
  tryInvert: true,
  tryDownscale: true,
  minLineCount: 1,
}

let wasmInitPromise: Promise<boolean> | null = null

/**
 * Menyiapkan modul WebAssembly ZXing-C++ lokal sekali per sesi halaman.
 */
export function ensureWasmScannerReady(): Promise<boolean> {
  if (typeof WebAssembly === 'undefined') {
    return Promise.resolve(false)
  }
  if (!wasmInitPromise) {
    wasmInitPromise = prepareZXingModule({
      overrides: {
        locateFile: (fileName: string) =>
          fileName.endsWith('.wasm') ? zxingReaderWasmUrl : fileName,
      },
      fireImmediately: true,
    })
      .then(() => true)
      .catch(() => {
        wasmInitPromise = null
        return false
      })
  }
  return wasmInitPromise
}

/**
 * Memindai satu frame video melalui beberapa strategi ROI & kontras menggunakan ZXing-C++ WASM.
 */
export async function decodeBarcodeFromVideoFrame(
  videoEl: HTMLVideoElement,
  scratchCanvas: HTMLCanvasElement,
  passIndex: number
): Promise<string | null> {
  const ready = await ensureWasmScannerReady()
  if (!ready) return null

  const vw = videoEl.videoWidth
  const vh = videoEl.videoHeight
  if (videoEl.readyState < 2 || vw <= 0 || vh <= 0) {
    return null
  }

  const ctx = scratchCanvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null

  const mode = passIndex % 3
  const isCenterRoi = mode !== 1
  const sx = isCenterRoi ? Math.round(vw * 0.14) : 0
  const sy = isCenterRoi ? Math.round(vh * 0.2) : 0
  const sw = isCenterRoi ? Math.max(1, Math.round(vw * 0.72)) : vw
  const sh = isCenterRoi ? Math.max(1, Math.round(vh * 0.6)) : vh

  if (scratchCanvas.width !== sw || scratchCanvas.height !== sh) {
    scratchCanvas.width = sw
    scratchCanvas.height = sh
  }

  ctx.save()
  ctx.filter =
    mode === 2 ? 'grayscale(1) contrast(1.65) brightness(1.08)' : 'none'
  ctx.drawImage(videoEl, sx, sy, sw, sh, 0, 0, sw, sh)
  ctx.restore()

  const imageData = ctx.getImageData(0, 0, sw, sh)
  const results = await readBarcodes(imageData, {
    ...BASE_READER_OPTIONS,
    binarizer: mode === 2 ? 'GlobalHistogram' : 'LocalAverage',
  })

  const matched = results.find((item) => item.isValid && item.text.trim())
  return matched ? matched.text.trim() : null
}

/**
 * Memindai file foto barcode batang menggunakan ZXing-C++ WASM dengan fallback binarizer.
 */
export async function decodeBarcodeFromImageBlob(
  blob: Blob
): Promise<string | null> {
  const ready = await ensureWasmScannerReady()
  if (!ready) return null

  for (const binarizer of ['LocalAverage', 'GlobalHistogram'] as const) {
    const results = await readBarcodes(blob, {
      ...BASE_READER_OPTIONS,
      binarizer,
    })
    const matched = results.find((item) => item.isValid && item.text.trim())
    if (matched) return matched.text.trim()
  }

  return null
}
