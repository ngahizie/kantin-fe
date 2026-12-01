import { beforeEach, describe, expect, it } from 'vitest'
import {
  PENDING_AUTO_OPEN_MAX_AGE_MS,
  addOwnedPendingTapId,
  clearOwnedPendingTapIds,
  getOwnedPendingTapIds,
  removeOwnedPendingTapId,
  shouldAutoOpenPendingTap,
} from '../pending-tap-session'
import type { TapTransaksiData } from '../types'

function makePendingTap(overrides: Partial<TapTransaksiData> = {}): TapTransaksiData {
  return {
    transaksi_id: 0,
    transaksiId: 0,
    total: 11000,
    waktu: new Date().toISOString(),
    menungguKonfirmasi: true,
    pendingId: 1,
    pembeli: {
      nama: 'Sinta Maharani',
      kelas: '7B',
      sisa_saldo: null,
      saldoSisa: null,
    },
    ...overrides,
  }
}

describe('pending-tap-session (Issue #262)', () => {
  beforeEach(() => {
    clearOwnedPendingTapIds()
  })

  it('tidak mengizinkan auto-open jika pendingId bukan milik sesi browser ini', () => {
    const tap = makePendingTap({ pendingId: 1 })
    expect(
      shouldAutoOpenPendingTap(tap, {
        ownedPendingIds: [],
        currentSesiId: 10,
        currentUserId: 5,
      })
    ).toBe(false)
  })

  it('mengizinkan auto-open setelah tap dicatat pada sesi yang sama (mis. saat refresh)', () => {
    addOwnedPendingTapId(501, 5, 10)
    const owned = getOwnedPendingTapIds(5, 10)
    const tap = makePendingTap({ pendingId: 501, sesiId: 10, kasirId: 5 })

    expect(
      shouldAutoOpenPendingTap(tap, {
        ownedPendingIds: owned,
        currentSesiId: 10,
        currentUserId: 5,
      })
    ).toBe(true)

    removeOwnedPendingTapId(501)
    expect(getOwnedPendingTapIds(5, 10)).toEqual([])
  })

  it('menolak auto-open jika sesiId atau kasirId berbeda', () => {
    addOwnedPendingTapId(501, 5, 10)
    const owned = getOwnedPendingTapIds(5, 10)

    expect(
      shouldAutoOpenPendingTap(makePendingTap({ pendingId: 501, sesiId: 99 }), {
        ownedPendingIds: owned,
        currentSesiId: 10,
        currentUserId: 5,
      })
    ).toBe(false)

    expect(
      shouldAutoOpenPendingTap(makePendingTap({ pendingId: 501, kasirId: 99 }), {
        ownedPendingIds: owned,
        currentSesiId: 10,
        currentUserId: 5,
      })
    ).toBe(false)
  })

  it('menolak auto-open jika pending lebih tua dari 30 menit', () => {
    const nowMs = Date.UTC(2026, 11, 1, 12, 0, 0)
    const oldTime = new Date(nowMs - PENDING_AUTO_OPEN_MAX_AGE_MS - 1000).toISOString()
    addOwnedPendingTapId(501, 5, 10)
    const owned = getOwnedPendingTapIds(5, 10)

    expect(
      shouldAutoOpenPendingTap(makePendingTap({ pendingId: 501, waktu: oldTime }), {
        ownedPendingIds: owned,
        currentSesiId: 10,
        currentUserId: 5,
        nowMs,
      })
    ).toBe(false)
  })
})
