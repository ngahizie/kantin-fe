import React, { useEffect, useRef, useState } from 'react'
import {
  Camera,
  Loader2,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  ImagePlus,
} from 'lucide-react'
import type { BarcodeFormat, IScannerControls } from '@zxing/browser'
import {
  decodeBarcodeFromImageBlob,
  decodeBarcodeFromVideoFrame,
  ensureWasmScannerReady,
} from '@/lib/barcode-wasm'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

interface BarcodeCameraDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onDetected: (code: string) => void
  continuous?: boolean
  cooldownMs?: number
  title?: string
  description?: string
}

// Nilai konstanta DecodeHintType di @zxing/library agar konfigurasi hint tidak butuh import runtime langsung.
const ZXING_HINT_POSSIBLE_FORMATS = 2
const ZXING_HINT_TRY_HARDER = 3

// Format barcode batang (1D) pada Chromium BarcodeDetector — abaikan QR BPOM/kemasan
const NATIVE_LINEAR_BARCODE_FORMATS = [
  'ean_13',
  'ean_8',
  'code_128',
  'code_39',
  'code_93',
  'upc_a',
  'upc_e',
  'itf',
  'codabar',
]

interface DetectedBarcode {
  rawValue?: string
}

interface NativeBarcodeDetector {
  detect: (
    source: HTMLVideoElement | HTMLCanvasElement | ImageBitmap
  ) => Promise<DetectedBarcode[]>
}

interface NativeBarcodeDetectorConstructor {
  new (options?: { formats?: string[] }): NativeBarcodeDetector
  getSupportedFormats?: () => Promise<string[]>
}

function getLinearBarcodeFormats(
  barcodeFormat?: typeof BarcodeFormat
): BarcodeFormat[] {
  // Prioritaskan & batasi pada format barcode batang (1D); abaikan QR BPOM/kemasan
  return [
    barcodeFormat?.EAN_13 ?? (7 as BarcodeFormat),
    barcodeFormat?.EAN_8 ?? (6 as BarcodeFormat),
    barcodeFormat?.UPC_A ?? (14 as BarcodeFormat),
    barcodeFormat?.UPC_E ?? (15 as BarcodeFormat),
    barcodeFormat?.CODE_128 ?? (4 as BarcodeFormat),
    barcodeFormat?.CODE_39 ?? (2 as BarcodeFormat),
    barcodeFormat?.CODE_93 ?? (3 as BarcodeFormat),
    barcodeFormat?.ITF ?? (8 as BarcodeFormat),
    barcodeFormat?.CODABAR ?? (1 as BarcodeFormat),
  ]
}

function checkAndUpdateCooldown(
  lastScanRef: React.MutableRefObject<{ code: string; at: number }>,
  code: string,
  continuous: boolean,
  cooldownMs: number
): boolean {
  const now = Date.now()
  if (continuous) {
    const isSameWithinCooldown =
      lastScanRef.current.code === code &&
      now - lastScanRef.current.at < cooldownMs
    if (isSameWithinCooldown) return false
  }
  lastScanRef.current = { code, at: now }
  return true
}

function mapCameraErrorMessage(err: unknown): string {
  const name = (err as { name?: string })?.name || ''
  const msg = (err as { message?: string })?.message || ''
  const lower = `${name} ${msg}`.toLowerCase()

  if (lower.includes('notallowed') || lower.includes('permission denied')) {
    return 'Izin akses kamera ditolak. Aktifkan izin kamera pada pengaturan browser lalu coba lagi.'
  }
  if (lower.includes('notfound') || lower.includes('requested device not found')) {
    return 'Kamera tidak ditemukan pada perangkat ini.'
  }
  if (lower.includes('notreadable') || lower.includes('trackstart')) {
    return 'Kamera sedang digunakan aplikasi lain. Tutup aplikasi tersebut lalu coba lagi.'
  }
  if (lower.includes('mediadevices') || lower.includes('secure context')) {
    return 'Browser tidak mendukung akses kamera pada konteks saat ini (pastikan memakai HTTPS atau localhost).'
  }
  return msg || 'Gagal mengaktifkan kamera pemindai barcode.'
}

async function waitForVideoElement(
  videoRef: React.RefObject<HTMLVideoElement | null>,
  isCancelled: () => boolean
): Promise<HTMLVideoElement | null> {
  for (let attempt = 0; attempt < 15; attempt += 1) {
    if (isCancelled()) return null
    if (videoRef.current) return videoRef.current
    await new Promise<void>((resolve) => {
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => resolve())
      } else {
        setTimeout(resolve, 16)
      }
    })
  }
  return videoRef.current
}

async function createNativeBarcodeDetector(): Promise<NativeBarcodeDetector | null> {
  if (typeof window === 'undefined') return null
  const DetectorCtor = (
    window as unknown as { BarcodeDetector?: NativeBarcodeDetectorConstructor }
  ).BarcodeDetector
  if (typeof DetectorCtor !== 'function') return null

  try {
    if (typeof DetectorCtor.getSupportedFormats === 'function') {
      const supported = await DetectorCtor.getSupportedFormats()
      const matchedFormats = NATIVE_LINEAR_BARCODE_FORMATS.filter((fmt) =>
        supported.includes(fmt)
      )
      if (matchedFormats.length === 0) return null
      return new DetectorCtor({ formats: matchedFormats })
    }
    return new DetectorCtor({ formats: NATIVE_LINEAR_BARCODE_FORMATS })
  } catch {
    return null
  }
}

export const BarcodeCameraDialog: React.FC<BarcodeCameraDialogProps> = ({
  open,
  onOpenChange,
  onDetected,
  continuous = true,
  cooldownMs = 1200,
  title = 'Scan Barcode via Kamera',
  description = 'Arahkan kamera ke barcode batang (garis) kemasan produk hingga terbaca otomatis.',
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const controlsRef = useRef<IScannerControls | null>(null)
  const onDetectedRef = useRef(onDetected)
  const lastScanRef = useRef<{ code: string; at: number }>({ code: '', at: 0 })

  const [devices, setDevices] = useState<MediaDeviceInfo[]>([])
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('')
  const [cameraError, setCameraError] = useState<string | null>(null)
  const [photoNotice, setPhotoNotice] = useState<string | null>(null)
  const [isScanningPhoto, setIsScanningPhoto] = useState(false)
  const [lastScannedCode, setLastScannedCode] = useState<string | null>(null)
  const [videoResolution, setVideoResolution] = useState<string | null>(null)
  const [zoomRange, setZoomRange] = useState<{
    min: number
    max: number
    step: number
    value: number
  } | null>(null)
  const [canTorch, setCanTorch] = useState(false)
  const [torchOn, setTorchOn] = useState(false)
  const [restartToken, setRestartToken] = useState(0)
  const currentSessionKey = `${open ? 'open' : 'closed'}:${selectedDeviceId}:${restartToken}`
  const [readySessionKey, setReadySessionKey] = useState<string | null>(null)
  const isInitializing = open && !cameraError && readySessionKey !== currentSessionKey

  useEffect(() => {
    onDetectedRef.current = onDetected
  }, [onDetected])

  const stopCameraResources = () => {
    controlsRef.current?.stop()
    controlsRef.current = null
    const videoEl = videoRef.current
    if (videoEl?.srcObject instanceof MediaStream) {
      videoEl.srcObject.getTracks().forEach((track) => track.stop())
      videoEl.srcObject = null
    }
  }

  const handleDialogOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      stopCameraResources()
      lastScanRef.current = { code: '', at: 0 }
      setLastScannedCode(null)
      setCameraError(null)
      setPhotoNotice(null)
      setReadySessionKey(null)
      setVideoResolution(null)
      setZoomRange(null)
      setCanTorch(false)
      setTorchOn(false)
    }
    onOpenChange(nextOpen)
  }

  const emitDetectedCode = (rawCode: string, activeControls?: IScannerControls) => {
    const code = rawCode.trim()
    if (!code) return false

    const accepted = checkAndUpdateCooldown(
      lastScanRef,
      code,
      continuous,
      cooldownMs
    )
    if (!accepted) return false

    setLastScannedCode(code)
    setPhotoNotice(null)
    onDetectedRef.current(code)

    if (!continuous) {
      activeControls?.stop()
      if (controlsRef.current && controlsRef.current !== activeControls) {
        controlsRef.current.stop()
      }
      controlsRef.current = null
      onOpenChange(false)
    }
    return true
  }
  const emitDetectedCodeRef = useRef(emitDetectedCode)
  useEffect(() => {
    emitDetectedCodeRef.current = emitDetectedCode
  })

  const handleToggleTorch = async () => {
    const controls = controlsRef.current
    if (!controls?.switchTorch) return
    const nextTorch = !torchOn
    try {
      await controls.switchTorch(nextTorch)
      setTorchOn(nextTorch)
    } catch {
      // Abaikan jika hardware tidak mengizinkan perubahan senter
    }
  }

  const handleZoomChange = async (nextZoom: number) => {
    setZoomRange((prev) => (prev ? { ...prev, value: nextZoom } : null))
    try {
      const videoEl = videoRef.current
      const track =
        videoEl?.srcObject instanceof MediaStream
          ? videoEl.srcObject.getVideoTracks()[0]
          : undefined
      if (track?.applyConstraints) {
        await track.applyConstraints({
          advanced: [{ zoom: nextZoom } as unknown as MediaTrackConstraintSet],
        })
      }
    } catch {
      // Abaikan jika driver kamera gagal mengubah zoom
    }
  }

  const handlePhotoSelected = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    setIsScanningPhoto(true)
    setPhotoNotice(null)
    try {
      let decoded = await decodeBarcodeFromImageBlob(file)
      if (!decoded) {
        // Fallback via @zxing/browser (1D-only + TRY_HARDER) untuk gambar statis bila WASM belum menangkap
        const zxing = await import('@zxing/browser')
        const { BarcodeFormat: LoadedBarcodeFormat, BrowserMultiFormatReader } = zxing
        const linearFormats = getLinearBarcodeFormats(LoadedBarcodeFormat)
        const hints = new Map<number, unknown>()
        hints.set(ZXING_HINT_TRY_HARDER, true)
        hints.set(ZXING_HINT_POSSIBLE_FORMATS, linearFormats)

        const imgUrl = URL.createObjectURL(file)
        try {
          const reader = new BrowserMultiFormatReader(
            hints as ConstructorParameters<typeof BrowserMultiFormatReader>[0]
          )
          if ('possibleFormats' in reader) {
            reader.possibleFormats = linearFormats
          }
          const result = await reader.decodeFromImageUrl(imgUrl)
          const format =
            typeof result?.getBarcodeFormat === 'function'
              ? result.getBarcodeFormat()
              : undefined
          if (format === undefined || linearFormats.includes(format)) {
            decoded = result?.getText()?.trim() || null
          }
        } catch {
          decoded = null
        } finally {
          URL.revokeObjectURL(imgUrl)
        }
      }

      if (decoded) {
        emitDetectedCode(decoded)
      } else {
        setPhotoNotice(
          'Barcode batang pada foto belum terbaca. Pastikan garis barcode tajam, utuh, dan tidak silau.'
        )
      }
    } finally {
      setIsScanningPhoto(false)
    }
  }

  useEffect(() => {
    if (!open) {
      stopCameraResources()
      lastScanRef.current = { code: '', at: 0 }
      return
    }

    let cancelled = false
    let nativeTimerId: number | null = null
    let wasmTimerId: number | null = null
    let attachedVideoEl: HTMLVideoElement | null = null

    const updateVideoResolution = () => {
      const el = attachedVideoEl
      if (el && el.videoWidth > 0 && el.videoHeight > 0) {
        setVideoResolution(`${el.videoWidth}×${el.videoHeight}`)
      }
    }

    const stopAll = () => {
      if (nativeTimerId !== null) {
        window.clearInterval(nativeTimerId)
        nativeTimerId = null
      }
      if (wasmTimerId !== null) {
        window.clearInterval(wasmTimerId)
        wasmTimerId = null
      }
      if (attachedVideoEl) {
        attachedVideoEl.removeEventListener('loadedmetadata', updateVideoResolution)
        attachedVideoEl.removeEventListener('resize', updateVideoResolution)
      }
      stopCameraResources()
    }

    const handleDetectedCode = (rawCode: string, activeControls?: IScannerControls) => {
      if (cancelled) return
      const accepted = emitDetectedCodeRef.current(rawCode, activeControls)
      if (accepted && !continuous) {
        cancelled = true
        stopAll()
      }
    }

    const startScanner = async () => {
      try {
        if (
          typeof navigator === 'undefined' ||
          !navigator.mediaDevices ||
          typeof navigator.mediaDevices.getUserMedia !== 'function'
        ) {
          throw new Error('navigator.mediaDevices tidak tersedia pada browser ini')
        }

        // Preload modul ZXing-C++ WASM paralel sembari menunggu izin kamera
        void ensureWasmScannerReady()

        const zxing = await import('@zxing/browser')
        if (cancelled) return

        const videoEl = await waitForVideoElement(videoRef, () => cancelled)
        if (!videoEl || cancelled) return

        attachedVideoEl = videoEl
        videoEl.addEventListener('loadedmetadata', updateVideoResolution)
        videoEl.addEventListener('resize', updateVideoResolution)

        const {
          BarcodeFormat: LoadedBarcodeFormat,
          BrowserCodeReader,
          BrowserMultiFormatReader,
        } = zxing

        const linearFormats = getLinearBarcodeFormats(LoadedBarcodeFormat)
        const hints = new Map<number, unknown>()
        hints.set(ZXING_HINT_TRY_HARDER, true)
        hints.set(ZXING_HINT_POSSIBLE_FORMATS, linearFormats)

        const reader = new BrowserMultiFormatReader(
          hints as ConstructorParameters<typeof BrowserMultiFormatReader>[0],
          {
            delayBetweenScanAttempts: 180,
            delayBetweenScanSuccess: 250,
          }
        )
        if ('possibleFormats' in reader) {
          reader.possibleFormats = linearFormats
        }

        const videoConstraints: MediaTrackConstraints = selectedDeviceId
          ? {
              deviceId: { exact: selectedDeviceId },
              width: { ideal: 1920 },
              height: { ideal: 1080 },
            }
          : {
              facingMode: { ideal: 'environment' },
              width: { ideal: 1920 },
              height: { ideal: 1080 },
            }

        const onZxingResult = (
          result:
            | {
                getText: () => string
                getBarcodeFormat?: () => BarcodeFormat
              }
            | undefined,
          _err: unknown,
          activeControls: IScannerControls
        ) => {
          if (cancelled || !result) return
          const detectedFormat =
            typeof result.getBarcodeFormat === 'function'
              ? result.getBarcodeFormat()
              : undefined
          if (
            detectedFormat !== undefined &&
            !linearFormats.includes(detectedFormat)
          ) {
            return
          }
          handleDetectedCode(result.getText(), activeControls)
        }

        const controls =
          typeof reader.decodeFromConstraints === 'function'
            ? await reader.decodeFromConstraints(
                { audio: false, video: videoConstraints },
                videoEl,
                onZxingResult
              )
            : await reader.decodeFromVideoDevice(
                selectedDeviceId || undefined,
                videoEl,
                onZxingResult
              )

        if (cancelled) {
          controls.stop()
          return
        }

        controlsRef.current = controls
        setCameraError(null)
        setReadySessionKey(currentSessionKey)
        updateVideoResolution()

        // Minta continuous autofocus jika didukung hardware & deteksi senter / zoom
        try {
          const activeTrack =
            videoEl.srcObject instanceof MediaStream
              ? videoEl.srcObject.getVideoTracks()[0]
              : undefined
          const caps = activeTrack?.getCapabilities?.() as
            | (MediaTrackCapabilities & {
                focusMode?: string[]
                torch?: boolean
                zoom?: { min?: number; max?: number; step?: number }
              })
            | undefined

          if (caps?.focusMode?.includes('continuous') && activeTrack?.applyConstraints) {
            await activeTrack.applyConstraints({
              advanced: [{ focusMode: 'continuous' } as unknown as MediaTrackConstraintSet],
            })
          }
          setCanTorch(Boolean(caps?.torch && controls.switchTorch))

          if (
            caps?.zoom &&
            typeof caps.zoom.min === 'number' &&
            typeof caps.zoom.max === 'number' &&
            caps.zoom.max > caps.zoom.min
          ) {
            const settings = activeTrack?.getSettings?.() as
              | (MediaTrackSettings & { zoom?: number })
              | undefined
            setZoomRange({
              min: caps.zoom.min,
              max: caps.zoom.max,
              step: caps.zoom.step || 0.1,
              value: settings?.zoom ?? caps.zoom.min,
            })
          }
        } catch {
          // Abaikan bila kamera tidak mendukung focusMode / torch / zoom
        }

        // Mesin utama: ZXing-C++ WASM (multi-ROI + kontras adaptif, khusus barcode batang)
        const wasmCanvas = document.createElement('canvas')
        let wasmBusy = false
        let wasmPass = 0
        wasmTimerId = window.setInterval(async () => {
          if (cancelled || wasmBusy) return
          wasmBusy = true
          const pass = wasmPass++
          try {
            const code = await decodeBarcodeFromVideoFrame(
              videoEl,
              wasmCanvas,
              pass
            )
            if (!cancelled && code) {
              handleDetectedCode(code, controls)
            }
          } catch {
            // Abaikan frame gagal; fallback tetap berjalan
          } finally {
            wasmBusy = false
          }
        }, 110)

        // Akselerator paralel: Chromium BarcodeDetector bila tersedia (khusus 1D)
        const nativeDetector = await createNativeBarcodeDetector()
        if (!cancelled && nativeDetector) {
          let detectingNative = false
          nativeTimerId = window.setInterval(async () => {
            if (cancelled || detectingNative) return
            if (videoEl.readyState < 2 || videoEl.videoWidth === 0 || videoEl.videoHeight === 0) {
              return
            }
            detectingNative = true
            try {
              const found = await nativeDetector.detect(videoEl)
              if (!cancelled && found.length > 0 && found[0]?.rawValue) {
                handleDetectedCode(found[0].rawValue, controls)
              }
            } catch {
              // Fallback tetap ditangani WASM & ZXing-js
            } finally {
              detectingNative = false
            }
          }, 160)
        }

        try {
          const list = await BrowserCodeReader.listVideoInputDevices()
          if (!cancelled && list.length > 0) {
            setDevices(list)
          }
        } catch {
          // Abaikan error enumerasi kamera sekunder
        }
      } catch (err: unknown) {
        if (cancelled) return
        setCameraError(mapCameraErrorMessage(err))
      }
    }

    void startScanner()

    return () => {
      cancelled = true
      stopAll()
    }
  }, [open, selectedDeviceId, continuous, cooldownMs, onOpenChange, restartToken, currentSessionKey])

  return (
    <Dialog open={open} onOpenChange={handleDialogOpenChange}>
      <DialogContent className='max-w-md'>
        <DialogHeader>
          <DialogTitle className='flex items-center gap-2'>
            <Camera className='size-5 text-primary' />
            <span>{title}</span>
          </DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <div className='space-y-3'>
          <div className='flex flex-wrap items-center justify-between gap-2'>
            <div className='flex flex-wrap items-center gap-1.5'>
              <Badge variant='secondary' className='text-xs font-medium'>
                {continuous
                  ? `Scan berulang (jeda ${(cooldownMs / 1000).toFixed(1)} dtk)`
                  : 'Scan sekali lalu terisi'}
              </Badge>
              {videoResolution && !cameraError && (
                <Badge
                  variant='outline'
                  className='font-mono text-[11px] text-muted-foreground'
                >
                  {videoResolution}
                </Badge>
              )}
            </div>
            <div className='flex items-center gap-2'>
              {canTorch && !cameraError && (
                <Button
                  type='button'
                  size='sm'
                  variant={torchOn ? 'default' : 'outline'}
                  className='h-6 px-2 text-xs'
                  onClick={() => void handleToggleTorch()}
                >
                  {torchOn ? 'Senter: Nyala' : 'Senter'}
                </Button>
              )}
              {lastScannedCode && (
                <Badge
                  variant='outline'
                  className='gap-1 border-emerald-500/40 bg-emerald-500/10 font-mono text-xs text-emerald-700 dark:text-emerald-300'
                >
                  <CheckCircle2 className='size-3.5' />
                  <span>Terbaca: {lastScannedCode}</span>
                </Badge>
              )}
            </div>
          </div>

          {devices.length > 1 && (
            <Select
              value={selectedDeviceId || '__auto__'}
              onValueChange={(val) => {
                setTorchOn(false)
                setCanTorch(false)
                setZoomRange(null)
                setVideoResolution(null)
                setReadySessionKey(null)
                setSelectedDeviceId(val === '__auto__' ? '' : val)
              }}
            >
              <SelectTrigger className='h-9 text-xs' aria-label='Pilih Kamera'>
                <SelectValue placeholder='Kamera Otomatis (Utama / Belakang)' />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value='__auto__'>
                  Kamera Otomatis (Utama / Belakang)
                </SelectItem>
                {devices.map((device, index) => (
                  <SelectItem
                    key={device.deviceId || `cam-${index}`}
                    value={device.deviceId}
                  >
                    {device.label || `Kamera ${index + 1}`}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          {zoomRange && !cameraError && (
            <div className='flex items-center gap-2 text-xs text-muted-foreground'>
              <span className='shrink-0'>Zoom</span>
              <input
                type='range'
                min={zoomRange.min}
                max={zoomRange.max}
                step={zoomRange.step}
                value={zoomRange.value}
                onChange={(e) => void handleZoomChange(Number(e.target.value))}
                className='h-1.5 w-full accent-primary'
                aria-label='Zoom Kamera'
              />
              <span className='w-10 shrink-0 text-right font-mono'>
                {zoomRange.value.toFixed(1)}×
              </span>
            </div>
          )}

          <div className='relative aspect-video w-full overflow-hidden rounded-lg border border-border bg-black'>
            <video
              ref={videoRef}
              muted
              playsInline
              autoPlay
              className='h-full w-full object-cover'
              data-testid='barcode-camera-video'
            />

            {/* Bingkai panduan tengah */}
            {!cameraError && (
              <div className='pointer-events-none absolute inset-0 flex items-center justify-center'>
                <div className='h-28 w-4/5 max-w-xs rounded-lg border-2 border-primary/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]' />
              </div>
            )}

            {isInitializing && !cameraError && (
              <div className='absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/70 text-xs text-white'>
                <Loader2 className='size-6 animate-spin' />
                <span>Menyiapkan kamera...</span>
              </div>
            )}

            {cameraError && (
              <div
                className='absolute inset-0 flex flex-col items-center justify-center gap-3 bg-muted/95 p-4 text-center'
                data-testid='barcode-camera-error'
              >
                <AlertCircle className='size-8 text-destructive' />
                <p className='text-xs font-medium text-destructive'>
                  {cameraError}
                </p>
                <Button
                  type='button'
                  size='sm'
                  variant='outline'
                  onClick={() => {
                    setCameraError(null)
                    setReadySessionKey(null)
                    setVideoResolution(null)
                    setZoomRange(null)
                    setCanTorch(false)
                    setTorchOn(false)
                    setRestartToken((t) => t + 1)
                  }}
                  className='gap-1.5 text-xs'
                >
                  <RefreshCw className='size-3.5' />
                  <span>Coba Aktifkan Ulang</span>
                </Button>
              </div>
            )}
          </div>

          <p className='text-center text-[11px] text-muted-foreground'>
            Fokus ke barcode batang (EAN/UPC/Code-128), kode QR kemasan diabaikan. Jika webcam buram, gunakan tombol Scan dari Foto.
          </p>

          {photoNotice && (
            <p className='text-center text-xs text-amber-600 dark:text-amber-400'>
              {photoNotice}
            </p>
          )}
        </div>

        <DialogFooter className='flex-wrap gap-2 sm:justify-between'>
          <div>
            <input
              ref={fileInputRef}
              type='file'
              accept='image/*'
              data-testid='input-barcode-photo-upload'
              className='hidden'
              onChange={(e) => void handlePhotoSelected(e)}
            />
            <Button
              type='button'
              variant='secondary'
              size='sm'
              disabled={isScanningPhoto}
              onClick={() => fileInputRef.current?.click()}
              data-testid='btn-barcode-scan-photo'
              className='gap-1.5'
            >
              {isScanningPhoto ? (
                <Loader2 className='size-4 animate-spin' />
              ) : (
                <ImagePlus className='size-4' />
              )}
              <span>{isScanningPhoto ? 'Membaca Foto...' : 'Scan dari Foto'}</span>
            </Button>
          </div>
          <Button
            type='button'
            variant='outline'
            onClick={() => onOpenChange(false)}
          >
            Selesai / Tutup
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
