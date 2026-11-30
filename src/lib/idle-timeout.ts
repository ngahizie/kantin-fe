/** Ambang peringatan sebelum auto-logout: 60 detik. */
export const IDLE_WARNING_MS = 60_000

/** Default saat backend belum mengirim nilai: 2 menit untuk uji cepat. */
export const DEFAULT_IDLE_TIMEOUT_SECONDS = 120

export type IdleStatus = 'active' | 'warning' | 'expired'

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
  timeoutMs: number,
): IdleStatus {
  const batasMs = Math.max(1, timeoutMs)
  const sisaMs = lastActivityAt + batasMs - nowMs
  if (sisaMs <= 0) return 'expired'
  if (sisaMs <= IDLE_WARNING_MS) return 'warning'
  return 'active'
}
