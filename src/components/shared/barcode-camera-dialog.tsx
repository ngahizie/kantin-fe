import React, { useEffect, useRef, useState } from 'react'
import { Camera, Loader2, RefreshCw, AlertCircle, CheckCircle2 } from 'lucide-react'
import type { IScannerControls } from '@zxing/browser'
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

const ZXING_HINT_POSSIBLE_FORMATS = 2
const ZXING_HINT_TRY_HARDER = 3

const NATIVE_BARCODE_FORMATS = [
  'ean_13',
  'ean_8',
  'code_128',
  'code_39',
  'upc_a',
  'upc_e',
  'itf',
  'codabar',
  'qr_code',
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
      const matchedFormats = NATIVE_BARCODE_FORMATS.filter((fmt) =>
        supported.includes(fmt)
      )
      if (matchedFormats.length > 0) {
        return new DetectorCtor({ formats: matchedFormats })
      }
    }
    return new DetectorCtor()
  } catch {
    try {
      return new DetectorCtor()
    } catch {
      return null
    }
  }
}

export const BarcodeCameraDialog: React.FC<BarcodeCameraDialogProps> = ({
  open,
  onOpenChange,
  onDetected,
  continuous = true,
  cooldownMs = 1200,
  title = 'Scan Barcode via Kamera',
  description = 'Arahkan kamera ke barcode kemasan produk hingga terbaca otomatis.',
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const controlsRef = useRef<IScannerControls | null>(null)
  const onDetectedRef = useRef(onDetected)
  const lastScanRef = useRef<{ code: string; at: number }>({ code: '', at: 0 })

  const [devices, setDevices] = useState<MediaDeviceInfo[]>([])
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('')
  const [cameraError, setCameraError] = useState<string | null>(null)
  const [lastScannedCode, setLastScannedCode] = useState<string | null>(null)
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
      setReadySessionKey(null)
      setCanTorch(false)
      setTorchOn(false)
    }
    onOpenChange(nextOpen)
  }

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

  useEffect(() => {
    if (!open) {
      stopCameraResources()
      lastScanRef.current = { code: '', at: 0 }
      return
    }

    let cancelled = false
    let nativeTimerId: number | null = null

    const stopAll = () => {
      if (nativeTimerId !== null) {
        window.clearInterval(nativeTimerId)
        nativeTimerId = null
      }
      stopCameraResources()
    }

    const handleDetectedCode = (rawCode: string, activeControls?: IScannerControls) => {
      if (cancelled) return
      const code = rawCode.trim()
      if (!code) return

      const now = Date.now()
      if (continuous) {
        const isSameWithinCooldown =
          lastScanRef.current.code === code &&
          now - lastScanRef.current.at < cooldownMs
        if (isSameWithinCooldown) return
      }

      lastScanRef.current = { code, at: now }
      setLastScannedCode(code)
      onDetectedRef.current(code)

      if (!continuous) {
        cancelled = true
        if (nativeTimerId !== null) {
          window.clearInterval(nativeTimerId)
          nativeTimerId = null
        }
        activeControls?.stop()
        controlsRef.current?.stop()
        controlsRef.current = null
        onOpenChange(false)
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

        const zxing = await import('@zxing/browser')
        if (cancelled) return

        const videoEl = await waitForVideoElement(videoRef, () => cancelled)
        if (!videoEl || cancelled) return

        const { BarcodeFormat, BrowserCodeReader, BrowserMultiFormatReader } = zxing
        const hints = new Map<number, unknown>()
        hints.set(ZXING_HINT_TRY_HARDER, true)

        if (BarcodeFormat) {
          const formats = [
            BarcodeFormat.EAN_13,
            BarcodeFormat.EAN_8,
            BarcodeFormat.CODE_128,
            BarcodeFormat.CODE_39,
            BarcodeFormat.UPC_A,
            BarcodeFormat.UPC_E,
            BarcodeFormat.ITF,
            BarcodeFormat.CODABAR,
            BarcodeFormat.QR_CODE,
          ].filter((fmt): fmt is NonNullable<typeof fmt> => fmt !== undefined)

          if (formats.length > 0) {
            hints.set(ZXING_HINT_POSSIBLE_FORMATS, formats)
          }
        }

        const reader = new BrowserMultiFormatReader(
          hints as ConstructorParameters<typeof BrowserMultiFormatReader>[0],
          {
            delayBetweenScanAttempts: 120,
            delayBetweenScanSuccess: 250,
          }
        )

        const videoConstraints: MediaTrackConstraints = selectedDeviceId
          ? {
              deviceId: { exact: selectedDeviceId },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            }
          : {
              facingMode: { ideal: 'environment' },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            }

        const onZxingResult = (
          result: { getText: () => string } | undefined,
          _err: unknown,
          activeControls: IScannerControls
        ) => {
          if (!result) return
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

        // Minta continuous autofocus jika didukung hardware & deteksi dukungan senter
        try {
          const activeTrack =
            videoEl.srcObject instanceof MediaStream
              ? videoEl.srcObject.getVideoTracks()[0]
              : undefined
          const caps = activeTrack?.getCapabilities?.() as
            | (MediaTrackCapabilities & { focusMode?: string[]; torch?: boolean })
            | undefined

          if (caps?.focusMode?.includes('continuous') && activeTrack?.applyConstraints) {
            await activeTrack.applyConstraints({
              advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet],
            })
          }
          setCanTorch(Boolean(caps?.torch && controls.switchTorch))
        } catch {
          // Abaikan bila kamera tidak mendukung focusMode / torch
        }

        // Jalankan Chromium BarcodeDetector paralel sebagai akselerator 1D barcode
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
              // Fallback tetap ditangani ZXing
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
            <Badge variant='secondary' className='text-xs font-medium'>
              {continuous
                ? `Scan berulang (jeda ${(cooldownMs / 1000).toFixed(1)} dtk)`
                : 'Scan sekali lalu terisi'}
            </Badge>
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

          {!cameraError && (
            <p className='text-center text-xs text-muted-foreground'>
              Pastikan cahaya cukup dan posisikan barcode sekitar 10–25 cm agar kamera fokus dengan jelas.
            </p>
          )}
        </div>

        <DialogFooter>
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
