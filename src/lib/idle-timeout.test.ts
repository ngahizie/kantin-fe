import { describe, expect, it } from 'vitest'
import { DEFAULT_IDLE_TIMEOUT_SECONDS, IDLE_WARNING_MS, statusIdle } from './idle-timeout'

describe('statusIdle', () => {
  const mulai = 1_000_000

  it('aktif bila belum memasuki ambang peringatan', () => {
    expect(statusIdle(mulai, mulai + 59_000, 120_000)).toBe('active')
  })

  it('warning pada 60 detik sebelum habis', () => {
    expect(statusIdle(mulai, mulai + 120_000 - IDLE_WARNING_MS, 120_000)).toBe('warning')
  })

  it('expired tepat pada batas waktu', () => {
    expect(statusIdle(mulai, mulai + 120_000, 120_000)).toBe('expired')
  })

  it('expired bila waktu mundur dibatasi ke 1 ms', () => {
    expect(statusIdle(mulai, mulai + 5, 0)).toBe('expired')
  })

  it('default 120 detik sesuai konfigurasi uji cepat', () => {
    expect(DEFAULT_IDLE_TIMEOUT_SECONDS).toBe(120)
  })
})
