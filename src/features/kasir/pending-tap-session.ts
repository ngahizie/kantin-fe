import type { TapTransaksiData } from './types'

export const PENDING_TAP_SESSION_KEY = 'kantin_kasir_owned_pending_taps'
export const PENDING_AUTO_OPEN_MAX_AGE_MS = 30 * 60 * 1000

interface StoredOwnedPendingTaps {
  userId?: string | null
  sesiId?: number | null
  pendingIds: number[]
}

function readStoredOwnedPending(): StoredOwnedPendingTaps | null {
  if (typeof sessionStorage === 'undefined') return null
  try {
    const raw = sessionStorage.getItem(PENDING_TAP_SESSION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<StoredOwnedPendingTaps>
    if (!Array.isArray(parsed.pendingIds)) return null
    return {
      userId: parsed.userId ?? null,
      sesiId: parsed.sesiId ?? null,
      pendingIds: parsed.pendingIds
        .map(Number)
        .filter((id) => Number.isFinite(id) && id > 0),
    }
  } catch {
    return null
  }
}

function writeStoredOwnedPending(data: StoredOwnedPendingTaps): void {
  if (typeof sessionStorage === 'undefined') return
  try {
    sessionStorage.setItem(PENDING_TAP_SESSION_KEY, JSON.stringify(data))
  } catch {
    // Abaikan error quota storage
  }
}

export function getOwnedPendingTapIds(
  currentUserId?: string | number | null,
  currentSesiId?: number | null
): number[] {
  const stored = readStoredOwnedPending()
  if (!stored) return []
  if (
    stored.userId != null &&
    currentUserId != null &&
    stored.userId !== String(currentUserId)
  ) {
    return []
  }
  if (
    stored.sesiId != null &&
    currentSesiId != null &&
    stored.sesiId !== currentSesiId
  ) {
    return []
  }
  return stored.pendingIds
}

export function addOwnedPendingTapId(
  pendingId: number,
  currentUserId?: string | number | null,
  currentSesiId?: number | null
): void {
  const existing = getOwnedPendingTapIds(currentUserId, currentSesiId)
  const nextIds = Array.from(new Set([pendingId, ...existing]))
  writeStoredOwnedPending({
    userId: currentUserId != null ? String(currentUserId) : null,
    sesiId: currentSesiId ?? null,
    pendingIds: nextIds,
  })
}

export function removeOwnedPendingTapId(pendingId: number): void {
  const stored = readStoredOwnedPending()
  if (!stored) return
  const nextIds = stored.pendingIds.filter((id) => id !== pendingId)
  if (nextIds.length === 0) {
    clearOwnedPendingTapIds()
    return
  }
  writeStoredOwnedPending({ ...stored, pendingIds: nextIds })
}

export function clearOwnedPendingTapIds(): void {
  if (typeof sessionStorage === 'undefined') return
  try {
    sessionStorage.removeItem(PENDING_TAP_SESSION_KEY)
  } catch {
    // Abaikan error storage
  }
}

export function isPendingTapOwnedByCurrentSession(
  tap: TapTransaksiData,
  options: {
    ownedPendingIds: number[]
    currentSesiId?: number | null
    currentUserId?: string | number | null
  }
): boolean {
  if (!tap.pendingId) return false
  if (
    tap.sesiId != null &&
    options.currentSesiId != null &&
    tap.sesiId !== options.currentSesiId
  ) {
    return false
  }
  if (
    tap.kasirId != null &&
    options.currentUserId != null &&
    String(tap.kasirId) !== String(options.currentUserId)
  ) {
    return false
  }
  return options.ownedPendingIds.includes(tap.pendingId)
}

export function shouldAutoOpenPendingTap(
  tap: TapTransaksiData,
  options: {
    ownedPendingIds: number[]
    currentSesiId?: number | null
    currentUserId?: string | number | null
    nowMs?: number
  }
): boolean {
  if (!isPendingTapOwnedByCurrentSession(tap, options)) return false

  if (tap.waktu) {
    const parsedMs = Date.parse(tap.waktu)
    if (!Number.isNaN(parsedMs)) {
      const nowMs = options.nowMs ?? Date.now()
      if (nowMs - parsedMs > PENDING_AUTO_OPEN_MAX_AGE_MS) {
        return false
      }
    }
  }

  return true
}
