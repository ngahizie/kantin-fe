import { describe, expect, it } from 'vitest'
import {
  DEFAULT_IDLE_TIMEOUT_SECONDS,
  IDLE_WARNING_MS,
  POINTER_MOVE_THRESHOLD_PX,
  shouldCountPointerMove,
  statusIdle,
} from './idle-timeout'

describe('statusIdle', () => {
  const mulai = 1_000_000

  it('aktif bila belum memasuki ambang peringatan', () => {
    expect(statusIdle(mulai, mulai + 59_000, 120_000)).toBe('active')
  })

  it('warning pada 60 detik sebelum habis', () => {
    expect(statusIdle(mulai, mulai + 120_000 - IDLE_WARNING_MS, 120_000)).toBe(
      'warning'
    )
  })

  it('expired tepat pada batas waktu', () => {
    expect(statusIdle(mulai, mulai + 120_000, 120_000)).toBe('expired')
  })

  it('expired bila batas waktu bernilai nol atau negatif (dibatasi ke 1 ms)', () => {
    expect(statusIdle(mulai, mulai + 5, 0)).toBe('expired')
    expect(statusIdle(mulai, mulai + 1, -100)).toBe('expired')
  })

  it('default 120 detik sesuai konfigurasi uji cepat', () => {
    expect(DEFAULT_IDLE_TIMEOUT_SECONDS).toBe(120)
  })
})

describe('shouldCountPointerMove', () => {
  it('menghitung gerakan pertama saat posisi sebelumnya belum ada', () => {
    expect(shouldCountPointerMove(null, { x: 100, y: 100 })).toBe(true)
  })

  it('mengabaikan jitter kecil di bawah ambang 10 px', () => {
    expect(
      shouldCountPointerMove({ x: 100, y: 100 }, { x: 105, y: 105 })
    ).toBe(false)
    expect(POINTER_MOVE_THRESHOLD_PX).toBe(10)
  })

  it('menghitung gerakan cursor nyata >= 10 px', () => {
    expect(
      shouldCountPointerMove({ x: 100, y: 100 }, { x: 110, y: 100 })
    ).toBe(true)
    expect(
      shouldCountPointerMove({ x: 100, y: 100 }, { x: 106, y: 108 })
    ).toBe(true)
  })
})
