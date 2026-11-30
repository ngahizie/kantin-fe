import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page, userEvent } from 'vitest/browser'
import { katalogApi } from '@/features/katalog/api/katalog-api'
import { DEFAULT_PENGATURAN_KANTIN } from '@/features/pengaturan/types'
import { pengaturanApi } from '@/features/pengaturan/api/pengaturan-api'
import { useCartStore } from '@/stores/use-cart-store'
import { usePengaturanStore } from '@/stores/use-pengaturan-store'
import { beepAudioEngine } from '@/hooks/use-beep-audio'
import { kasirApi } from '../api/kasir-api'
import { KasirPosPage } from '../kasir-pos-page'

const cameraMocks = vi.hoisted(() => ({
  stop: vi.fn(),
  triggerResult: null as null | ((code: string) => void),
  lastHints: null as Map<number, unknown> | null,
  lastOptions: null as Record<string, unknown> | null,
  lastConstraints: null as MediaStreamConstraints | null,
}))

vi.mock('@zxing/browser', () => ({
  BarcodeFormat: {
    EAN_13: 7,
    EAN_8: 6,
    CODE_128: 4,
    CODE_39: 2,
    UPC_A: 14,
    UPC_E: 15,
    ITF: 8,
    CODABAR: 1,
    QR_CODE: 11,
  },
  BrowserCodeReader: {
    listVideoInputDevices: vi.fn().mockResolvedValue([
      { deviceId: 'cam-1', kind: 'videoinput', label: 'Kamera Belakang', groupId: 'g1' },
    ]),
  },
  BrowserMultiFormatReader: class MockReader {
    constructor(hints?: Map<number, unknown>, options?: Record<string, unknown>) {
      cameraMocks.lastHints = hints ?? null
      cameraMocks.lastOptions = options ?? null
    }

    async decodeFromConstraints(
      constraints: MediaStreamConstraints,
      _video: HTMLVideoElement,
      callback: (
        result: { getText: () => string } | undefined,
        err: unknown,
        controls: { stop: () => void }
      ) => void
    ) {
      cameraMocks.lastConstraints = constraints
      const controls = { stop: cameraMocks.stop }
      cameraMocks.triggerResult = (code: string) => {
        callback({ getText: () => code }, undefined, controls)
      }
      return controls
    }
  },
}))

const activeMenu = {
  id: 201,
  kategoriId: 1,
  nama: 'Teh Botol Sosro',
  kodeBarcode: '8996001300112',
  hargaJual: 5000,
  satuan: 'BOTOL',
  fotoUrl: null,
  stokMinimum: 3,
  stokBerjalan: 15,
  aktif: true,
}

const inactiveMenu = {
  id: 202,
  kategoriId: 1,
  nama: 'Cokelat Nonaktif',
  kodeBarcode: '8990009990001',
  hargaJual: 7000,
  satuan: 'PCS',
  fotoUrl: null,
  stokMinimum: 2,
  stokBerjalan: 5,
  aktif: false,
}

function setupPosMocks() {
  vi.spyOn(katalogApi, 'getMenuList').mockResolvedValue([activeMenu, inactiveMenu])
  vi.spyOn(katalogApi, 'getKategoriList').mockResolvedValue([
    { id: 1, nama: 'Minuman', aktif: true, urutan: 1 },
  ])
  vi.spyOn(pengaturanApi, 'getPengaturan').mockResolvedValue({
    ...DEFAULT_PENGATURAN_KANTIN,
    konfirmasiManual: false,
  })
  vi.spyOn(pengaturanApi, 'getTitikKasirList').mockResolvedValue([
    {
      id: 1,
      sekolahId: 1,
      nama: 'Kasir Utama',
      kode: 'KSR-01',
      aktif: true,
      createdAt: '2026-11-30T00:00:00Z',
      updatedAt: '2026-11-30T00:00:00Z',
    },
  ])
  vi.spyOn(kasirApi, 'getSesiAktif').mockResolvedValue({
    id: 10,
    titikKasirId: 1,
    titikKasirNama: 'Kasir Utama',
    tanggal: '2026-11-30',
    status: 'TERBUKA',
    dibukaAt: '2026-11-30T07:00:00Z',
    totalBruto: 0,
    totalVoid: 0,
    totalBersih: 0,
  })
  vi.spyOn(kasirApi, 'getRekapSesi').mockResolvedValue({
    sesiKasirId: 10,
    jumlahTransaksi: 0,
    jumlahVoid: 0,
    totalBruto: 0,
    totalVoid: 0,
    totalBersih: 0,
    totalSaldo: 0,
    totalTunai: 0,
  })
  vi.spyOn(kasirApi, 'getRiwayatTransaksiSesi').mockResolvedValue([])
  vi.spyOn(kasirApi, 'getTapMenunggu').mockResolvedValue([])
}

describe('POS Kasir Scan Barcode & Kamera (Issue #231)', () => {
  beforeEach(() => {
    localStorage.clear()
    useCartStore.getState().clearCart()
    usePengaturanStore.getState().setActiveTitikKasirId(1)
    cameraMocks.stop.mockClear()
    cameraMocks.triggerResult = null
    cameraMocks.lastHints = null
    cameraMocks.lastOptions = null
    cameraMocks.lastConstraints = null
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('menambah item dan menaikkan qty saat scan barcode + Enter, mereset input, dan menolak menu nonaktif / tidak dikenal tanpa memicu RFID tap', async () => {
    setupPosMocks()
    const tapSpy = vi.spyOn(kasirApi, 'prosesTap')
    const successSpy = vi.spyOn(beepAudioEngine, 'playSuccess').mockImplementation(() => {})
    const errorSpy = vi.spyOn(beepAudioEngine, 'playError').mockImplementation(() => {})

    const screen = await render(<KasirPosPage />)
    await expect.element(screen.getByText('Teh Botol Sosro').first()).toBeInTheDocument()

    const searchInput = screen.getByPlaceholder('Cari nama menu atau scan barcode...')

    // Scan 1 via input + Enter -> masuk keranjang qty 1
    await userEvent.fill(searchInput, '8996001300112')
    await userEvent.keyboard('{Enter}')

    expect(useCartStore.getState().items).toHaveLength(1)
    expect(useCartStore.getState().items[0].qty).toBe(1)
    expect((searchInput.element() as HTMLInputElement).value).toBe('')
    expect(successSpy).toHaveBeenCalledTimes(1)

    // Scan 2 barcode sama + Enter -> qty bertambah menjadi 2
    await userEvent.fill(searchInput, '8996001300112')
    await userEvent.keyboard('{Enter}')

    expect(useCartStore.getState().items[0].qty).toBe(2)
    expect((searchInput.element() as HTMLInputElement).value).toBe('')
    expect(successSpy).toHaveBeenCalledTimes(2)

    // Scan menu nonaktif -> tidak masuk keranjang, playError dipanggil, input direset
    await userEvent.fill(searchInput, '8990009990001')
    await userEvent.keyboard('{Enter}')

    expect(useCartStore.getState().items).toHaveLength(1)
    expect(useCartStore.getState().items[0].qty).toBe(2)
    expect(errorSpy).toHaveBeenCalledTimes(1)
    expect((searchInput.element() as HTMLInputElement).value).toBe('')

    // Scan barcode tidak terdaftar -> playError dipanggil kembali
    await userEvent.fill(searchInput, '9999999999999')
    await userEvent.keyboard('{Enter}')

    expect(errorSpy).toHaveBeenCalledTimes(2)
    expect(tapSpy).not.toHaveBeenCalled()
  })

  it('membuka pemindai kamera, menambahkan barang saat terbaca dengan cooldown anti-ganda, dan menghentikan stream saat ditutup', async () => {
    setupPosMocks()
    vi.spyOn(beepAudioEngine, 'playSuccess').mockImplementation(() => {})

    const screen = await render(<KasirPosPage />)
    await expect.element(screen.getByText('Teh Botol Sosro').first()).toBeInTheDocument()

    await userEvent.click(screen.getByTestId('btn-kasir-scan-camera'))
    await expect
      .element(page.getByText('Scan Barcode Produk (POS Kasir)'))
      .toBeInTheDocument()

    await vi.waitFor(() => {
      expect(cameraMocks.triggerResult).not.toBeNull()
    })

    // Pastikan ZXing dikonfigurasi dengan TRY_HARDER, format retail, dan resolusi HD
    expect(cameraMocks.lastHints?.get(3)).toBe(true)
    expect(cameraMocks.lastHints?.get(2)).toEqual(
      expect.arrayContaining([7, 6, 4, 2, 14, 15, 8, 1, 11])
    )
    expect(cameraMocks.lastOptions).toMatchObject({
      delayBetweenScanAttempts: 180,
      delayBetweenScanSuccess: 250,
    })
    expect(cameraMocks.lastConstraints).toMatchObject({
      audio: false,
      video: {
        facingMode: { ideal: 'environment' },
        width: { ideal: 1920 },
        height: { ideal: 1080 },
      },
    })

    // Simulasikan dua deteksi cepat berturut-turut pada kode yang sama -> hanya 1 yang diproses karena cooldown 1.2 dtk
    cameraMocks.triggerResult?.('8996001300112')
    cameraMocks.triggerResult?.('8996001300112')

    await vi.waitFor(() => {
      expect(useCartStore.getState().items).toHaveLength(1)
    })
    expect(useCartStore.getState().items[0].qty).toBe(1)

    await userEvent.click(page.getByRole('button', { name: /Selesai \/ Tutup/i }))
    expect(cameraMocks.stop).toHaveBeenCalled()
  })

  it('mendeteksi barcode melalui native BarcodeDetector paralel bila tersedia di browser', async () => {
    setupPosMocks()
    vi.spyOn(beepAudioEngine, 'playSuccess').mockImplementation(() => {})

    const originalBarcodeDetector = (
      window as unknown as { BarcodeDetector?: unknown }
    ).BarcodeDetector

    const detectMock = vi.fn().mockResolvedValue([{ rawValue: '8996001300112' }])
    class MockNativeBarcodeDetector {
      static async getSupportedFormats() {
        return ['ean_13', 'code_128', 'qr_code']
      }
      detect = detectMock
    }

    Object.defineProperty(window, 'BarcodeDetector', {
      configurable: true,
      writable: true,
      value: MockNativeBarcodeDetector,
    })

    try {
      const screen = await render(<KasirPosPage />)
      await expect.element(screen.getByText('Teh Botol Sosro').first()).toBeInTheDocument()

      await userEvent.click(screen.getByTestId('btn-kasir-scan-camera'))
      const videoEl = await vi.waitFor(() => {
        const el = document.querySelector(
          '[data-testid="barcode-camera-video"]'
        ) as HTMLVideoElement | null
        expect(el).not.toBeNull()
        return el!
      })

      Object.defineProperty(videoEl, 'readyState', { configurable: true, value: 4 })
      Object.defineProperty(videoEl, 'videoWidth', { configurable: true, value: 1280 })
      Object.defineProperty(videoEl, 'videoHeight', { configurable: true, value: 720 })

      await vi.waitFor(
        () => {
          expect(detectMock).toHaveBeenCalled()
          expect(useCartStore.getState().items).toHaveLength(1)
        },
        { timeout: 3000 }
      )
      expect(useCartStore.getState().items[0].qty).toBe(1)
      await expect
        .element(page.getByText('Terbaca: 8996001300112'))
        .toBeInTheDocument()

      await userEvent.click(page.getByRole('button', { name: /Selesai \/ Tutup/i }))
    } finally {
      Object.defineProperty(window, 'BarcodeDetector', {
        configurable: true,
        writable: true,
        value: originalBarcodeDetector,
      })
    }
  })
})
