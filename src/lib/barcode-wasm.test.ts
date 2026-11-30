import { describe, it, expect } from 'vitest'
import {
  decodeBarcodeFromImageBlob,
  decodeBarcodeFromVideoFrame,
  ensureWasmScannerReady,
} from './barcode-wasm'

const L_CODES = [
  '0001101',
  '0011001',
  '0010011',
  '0111101',
  '0100011',
  '0110001',
  '0101111',
  '0111011',
  '0110111',
  '0001011',
]
const PARITY_BY_FIRST_DIGIT = [
  'LLLLLL',
  'LLGLGG',
  'LLGGLG',
  'LLGGGL',
  'LGLLGG',
  'LGGLLG',
  'LGGGLL',
  'LGLGLG',
  'LGLGGL',
  'LGGLGL',
]

function invertBits(bits: string): string {
  return [...bits].map((b) => (b === '1' ? '0' : '1')).join('')
}

function encodeEan13Bits(code: string): string {
  const first = Number(code[0])
  const parity = PARITY_BY_FIRST_DIGIT[first]
  let bits = '101'
  for (let i = 1; i <= 6; i += 1) {
    const d = Number(code[i])
    const l = L_CODES[d]
    bits +=
      parity[i - 1] === 'L' ? l : invertBits([...l].reverse().join(''))
  }
  bits += '01010'
  for (let i = 7; i <= 12; i += 1) {
    bits += invertBits(L_CODES[Number(code[i])])
  }
  bits += '101'
  return bits
}

function renderBarcodeCanvas(code: string): HTMLCanvasElement {
  const bits = encodeEan13Bits(code)
  const moduleWidth = 3
  const quietZone = 24
  const width = bits.length * moduleWidth + quietZone * 2
  const height = 140
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, width, height)
  ctx.fillStyle = '#000000'
  for (let i = 0; i < bits.length; i += 1) {
    if (bits[i] === '1') {
      ctx.fillRect(quietZone + i * moduleWidth, 16, moduleWidth, height - 32)
    }
  }
  return canvas
}

describe('barcode-wasm (ZXing-C++ WebAssembly)', () => {
  it('memuat modul WASM lokal dan mendekode barcode EAN-13 dari Blob foto secara akurat', async () => {
    const ready = await ensureWasmScannerReady()
    expect(ready).toBe(true)

    const canvas = renderBarcodeCanvas('8991002125025')
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((b) => {
        if (b) resolve(b)
        else reject(new Error('Gagal membuat Blob PNG'))
      }, 'image/png')
    })

    const decoded = await decodeBarcodeFromImageBlob(blob)
    expect(decoded).toBe('8991002125025')
  })

  it('mengembalikan null dengan aman bila video belum memiliki dimensi frame', async () => {
    const video = document.createElement('video')
    const scratch = document.createElement('canvas')
    const result = await decodeBarcodeFromVideoFrame(video, scratch, 0)
    expect(result).toBeNull()
  })
})
