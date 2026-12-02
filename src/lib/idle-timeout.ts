/** Ambang peringatan sebelum auto-logout: 60 detik. */
export const IDLE_WARNING_MS = 60_000

/** Default saat backend belum mengirim nilai: 15 menit setelah login. */
export const DEFAULT_IDLE_TIMEOUT_SECONDS = 900

/** Ambang gerak pointer minimum (px) agar jitter mouse tidak memicu aktivitas. */
export const POINTER_MOVE_THRESHOLD_PX = 10

/** Event internal saat ada request API non-heartbeat yang menandakan aplikasi aktif. */
export const API_ACTIVITY_EVENT = 'kantin:api-activity'

/** Kunci localStorage untuk menyinkronkan waktu aktivitas terakhir antar tab. */
export const IDLE_LAST_ACTIVITY_STORAGE_KEY = 'kantin_idle_last_activity_at'

export function readSharedIdleActivityAt(): number | null {
  if (typeof localStorage === 'undefined') return null
  try {
    const raw = localStorage.getItem(IDLE_LAST_ACTIVITY_STORAGE_KEY)
    if (!raw) return null
    const parsed = Number(raw)
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null
  } catch {
    return null
  }
}

export function writeSharedIdleActivityAt(timestampMs: number): void {
  if (typeof localStorage === 'undefined') return
  if (!Number.isFinite(timestampMs) || timestampMs <= 0) return
  try {
    localStorage.setItem(IDLE_LAST_ACTIVITY_STORAGE_KEY, String(timestampMs))
  } catch {
    // Abaikan error storage quota / private mode
  }
}

export function clearSharedIdleActivityAt(): void {
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.removeItem(IDLE_LAST_ACTIVITY_STORAGE_KEY)
  } catch {
    // Abaikan error storage
  }
}

export const idleRedirect = {
  toSignIn: () => {
    window.location.assign('/sign-in')
  },
}

type IdleStatus = 'active' | 'warning' | 'expired'

export interface PointerPosition {
  x: number
  y: number
}

/**
 * Tentukan status idle dari cap waktu aktivitas terakhir.
 *
 * @param lastActivityAt cap waktu aktivitas terakhir (epoch ms)
 * @param nowMs cap waktu sekarang (epoch ms)
 * @param timeoutMs batas idle dalam ms; nilai ≤ 0 dianggap 1 ms
 * @returns `active` bila masih jauh, `warning` bila ≤ 60 detik sebelum habis,
 *          `expired` bila sudah lewat batas
 */
export function statusIdle(
  lastActivityAt: number,
  nowMs: number,
  timeoutMs: number
): IdleStatus {
  const batasMs = Math.max(1, timeoutMs)
  const sisaMs = lastActivityAt + batasMs - nowMs
  if (sisaMs <= 0) return 'expired'
  if (sisaMs <= IDLE_WARNING_MS) return 'warning'
  return 'active'
}

/**
 * Tentukan apakah perpindahan pointer cukup besar untuk dihitung sebagai aktivitas.
 */
export function shouldCountPointerMove(
  prev: PointerPosition | null,
  next: PointerPosition,
  thresholdPx = POINTER_MOVE_THRESHOLD_PX
): boolean {
  if (!prev) return true
  const jarak = Math.hypot(next.x - prev.x, next.y - prev.y)
  return jarak >= thresholdPx
}

/**
 * Deteksi apakah pesan error 401 dari backend berasal dari berakhirnya sesi karena idle.
 */
export function isIdleTimeoutErrorMessage(message: unknown): boolean {
  if (typeof message !== 'string') return false
  const normalized = message.toLowerCase()
  return (
    normalized.includes('sesi berakhir karena tidak ada aktivitas') ||
    (normalized.includes('sesi berakhir') && normalized.includes('tidak ada aktivitas'))
  )
}
