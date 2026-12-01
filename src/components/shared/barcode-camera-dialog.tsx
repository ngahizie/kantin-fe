import React, { useEffect, useRef, useState } from 'react'
import { Camera, Loader2, RefreshCw, AlertCircle, CheckCircle2 } from 'lucide-react'
import type { BarcodeFormat, IScannerControls } from '@zxing/browser'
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

// DecodeHintType.TRY_HARDER bernilai 3 di @zxing/library; disetel agar scanner membaca barcode batang vertikal/padat lebih andal.
const ZXING_HINT_TRY_HARDER = 3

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
  const controlsRef = useRef<IScannerControls | null>(null)
  const onDetectedRef = useRef(onDetected)
  const lastScanRef = useRef<{ code: string; at: number }>({ code: '', at: 0 })

  const [devices, setDevices] = useState<MediaDeviceInfo[]>([])
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('')
  const [cameraError, setCameraError] = useState<string | null>(null)
  const [lastScannedCode, setLastScannedCode] = useState<string | null>(null)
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
    }
    onOpenChange(nextOpen)
  }

  useEffect(() => {
    if (!open) {
      stopCameraResources()
      lastScanRef.current = { code: '', at: 0 }
      return
    }

    let cancelled = false

    const startScanner = async () => {
      try {
        if (
          typeof navigator === 'undefined' ||
          !navigator.mediaDevices ||
          typeof navigator.mediaDevices.getUserMedia !== 'function'
        ) {
          throw new Error('navigator.mediaDevices tidak tersedia pada browser ini')
        }

        const {
          BarcodeFormat: LoadedBarcodeFormat,
          BrowserCodeReader,
          BrowserMultiFormatReader,
        } = await import('@zxing/browser')
        if (cancelled) return

        const videoEl = videoRef.current
        if (!videoEl) return

        const linearFormats = getLinearBarcodeFormats(LoadedBarcodeFormat)
        const reader = new BrowserMultiFormatReader(undefined, {
          delayBetweenScanAttempts: 150,
        })
        if (reader.hints instanceof Map) {
          reader.hints.set(ZXING_HINT_TRY_HARDER as never, true)
        }
        if ('possibleFormats' in reader) {
          reader.possibleFormats = linearFormats
        }

        const controls = await reader.decodeFromVideoDevice(
          selectedDeviceId || undefined,
          videoEl,
          (result, _err, activeControls) => {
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

            const code = result.getText().trim()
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
              activeControls.stop()
              controlsRef.current = null
              onOpenChange(false)
            }
          }
        )

        if (cancelled) {
          controls.stop()
          return
        }

        controlsRef.current = controls
        setCameraError(null)
        setReadySessionKey(currentSessionKey)

        if (typeof controls.streamVideoConstraintsApply === 'function') {
          try {
            await Promise.resolve(
              controls.streamVideoConstraintsApply({
                width: { ideal: 1280 },
                height: { ideal: 720 },
              })
            )
          } catch {
            // Abaikan jika perangkat kamera tidak mendukung penyesuaian resolusi
          }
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
      stopCameraResources()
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

          {devices.length > 1 && (
            <Select
              value={selectedDeviceId || '__auto__'}
              onValueChange={(val) =>
                setSelectedDeviceId(val === '__auto__' ? '' : val)
              }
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
                <div className='h-28 w-3/4 max-w-xs rounded-lg border-2 border-primary/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]' />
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
            Fokus ke barcode batang (EAN/UPC/Code-128). Kode QR kemasan diabaikan.
          </p>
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
