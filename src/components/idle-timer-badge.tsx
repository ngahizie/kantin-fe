import { Clock } from 'lucide-react'
import { useIdleDialogStore } from '@/stores/use-idle-dialog-store'

function formatIdleCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds))
  const minutes = Math.floor(safe / 60)
  const seconds = safe % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

/** Timer sementara untuk memantau hitung mundur sisa waktu sesi di semua role. */
export function IdleTimerBadge() {
  const remainingSeconds = useIdleDialogStore((s) => s.remainingSeconds)
  if (remainingSeconds === null) return null

  const formatted = formatIdleCountdown(remainingSeconds)
  const isWarning = remainingSeconds <= 60
  const ariaLabel = isWarning
    ? `Peringatan: sisa waktu sesi ${formatted}`
    : `Sisa waktu sesi ${formatted}`

  return (
    <div
      data-testid='idle-session-timer'
      role='status'
      aria-label={ariaLabel}
      title='Sisa waktu sesi'
      className={
        isWarning
          ? 'flex h-8 shrink-0 items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2 text-xs font-semibold tabular-nums text-amber-600 sm:gap-1.5 sm:px-2.5 dark:text-amber-400'
          : 'flex h-8 shrink-0 items-center gap-1 rounded-lg border border-border bg-muted/60 px-2 text-xs font-medium tabular-nums text-muted-foreground sm:gap-1.5 sm:px-2.5'
      }
    >
      <Clock className='h-3.5 w-3.5 shrink-0' />
      <span>
        <span className='hidden sm:inline'>Sesi: </span>
        {formatted}
      </span>
    </div>
  )
}
