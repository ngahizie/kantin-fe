import { Clock } from 'lucide-react'
import { useIdleDialogStore } from '@/stores/use-idle-dialog-store'

function formatIdleCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds))
  const minutes = Math.floor(safe / 60)
  const seconds = safe % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

/** Timer sementara untuk memantau hitung mundur session idle timeout (RTO) di semua role. */
export function IdleTimerBadge() {
  const remainingSeconds = useIdleDialogStore((s) => s.remainingSeconds)
  if (remainingSeconds === null) return null

  const isWarning = remainingSeconds <= 60

  return (
    <div
      data-testid='idle-session-timer'
      title='Sisa waktu sesi idle sementara (RTO)'
      className={
        isWarning
          ? 'flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 text-xs font-semibold tabular-nums text-amber-600 dark:text-amber-400'
          : 'flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-border bg-muted/60 px-2.5 text-xs font-medium tabular-nums text-muted-foreground'
      }
    >
      <Clock className='h-3.5 w-3.5 shrink-0' />
      <span>Sesi: {formatIdleCountdown(remainingSeconds)}</span>
    </div>
  )
}
