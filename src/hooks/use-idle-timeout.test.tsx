import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { toast } from 'sonner'
import { idleRedirect } from '@/lib/idle-timeout'
import { useAuthStore } from '@/stores/auth-store'
import { useCartStore } from '@/stores/use-cart-store'
import { useIdleTimeout } from './use-idle-timeout'

function IdleHarness() {
  useIdleTimeout()
  return (
    <div data-testid='export-review-scroll' style={{ overflow: 'auto', height: 100 }}>
      <div style={{ height: 500 }}>Review Ekspor</div>
    </div>
  )
}

function makeValidJwt() {
  const expFuture = Math.floor(Date.now() / 1000) + 3600
  return `header.${btoa(JSON.stringify({ exp: expFuture }))}.sig`
}

describe('useIdleTimeout (Issue #236)', () => {
  let assignSpy: ReturnType<typeof vi.fn>

  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-11-30T10:00:00.000Z'))
    vi.restoreAllMocks()

    assignSpy = vi.spyOn(idleRedirect, 'toSignIn').mockImplementation(() => {})

    const { auth } = useAuthStore.getState()
    auth.setAccessToken(makeValidJwt())
    useAuthStore.setState((state) => ({
      auth: { ...state.auth, idleTimeoutSeconds: 120 },
    }))
    useCartStore.getState().addItem({
      id: 1,
      kategoriId: 1,
      nama: 'Nasi Goreng',
      hargaJual: 15000,
      satuan: 'Porsi',
      stokMinimum: 1,
      stokBerjalan: 10,
      aktif: true,
    })
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('belum logout pada detik ke-119 dan logout + kosongkan keranjang tepat pada detik ke-120', async () => {
    const warningSpy = vi.spyOn(toast, 'warning').mockImplementation(() => '')
    const infoSpy = vi.spyOn(toast, 'info').mockImplementation(() => '')

    await render(<IdleHarness />)

    await vi.advanceTimersByTimeAsync(119_000)
    expect(useAuthStore.getState().auth.isAuthenticated()).toBe(true)
    expect(useCartStore.getState().items.length).toBe(1)
    expect(assignSpy).not.toHaveBeenCalled()
    expect(warningSpy).toHaveBeenCalledWith(
      expect.stringContaining('Gerakkan mouse atau tekan tombol untuk tetap masuk.'),
      expect.any(Object)
    )

    await vi.advanceTimersByTimeAsync(1_000)
    expect(useAuthStore.getState().auth.accessToken).toBe('')
    expect(useCartStore.getState().items.length).toBe(0)
    expect(infoSpy).toHaveBeenCalledWith(
      'Sesi berakhir karena tidak ada aktivitas. Silakan masuk kembali.'
    )
    expect(assignSpy).toHaveBeenCalledTimes(1)
  })

  it('gerak cursor (pointermove >= 10px) pada detik ke-119 membatalkan logout dan mereset timer penuh', async () => {
    const verifySpy = vi
      .spyOn(useAuthStore.getState().auth, 'verifySession')
      .mockResolvedValue(true)

    await render(<IdleHarness />)

    await vi.advanceTimersByTimeAsync(119_000)
    window.dispatchEvent(
      new PointerEvent('pointermove', { clientX: 100, clientY: 100 })
    )

    await vi.advanceTimersByTimeAsync(5_000)
    expect(useAuthStore.getState().auth.isAuthenticated()).toBe(true)
    expect(assignSpy).not.toHaveBeenCalled()
    expect(verifySpy).toHaveBeenCalledTimes(1)

    // Gerakan kecil (< 10px) dianggap jitter, tidak memperpanjang timer
    window.dispatchEvent(
      new PointerEvent('pointermove', { clientX: 103, clientY: 104 })
    )
    expect(verifySpy).toHaveBeenCalledTimes(1)

    // Masih aktif pada detik ke-114 setelah gerak cursor terakhir (114 + 5 = 119s)
    await vi.advanceTimersByTimeAsync(109_000)
    expect(assignSpy).not.toHaveBeenCalled()
  })

  it('scroll saat menge-review hasil ekspor menjaga sesi tetap aktif', async () => {
    const verifySpy = vi
      .spyOn(useAuthStore.getState().auth, 'verifySession')
      .mockResolvedValue(true)

    const screen = await render(<IdleHarness />)
    const container = screen.getByTestId('export-review-scroll').element()

    await vi.advanceTimersByTimeAsync(119_000)
    container.dispatchEvent(new Event('scroll'))

    await vi.advanceTimersByTimeAsync(2_000)
    expect(useAuthStore.getState().auth.isAuthenticated()).toBe(true)
    expect(assignSpy).not.toHaveBeenCalled()
    expect(verifySpy).toHaveBeenCalledTimes(1)
  })

  it('keydown pada detik ke-119 mengirim heartbeat (throttle 30s) dan memperpanjang sesi', async () => {
    const verifySpy = vi
      .spyOn(useAuthStore.getState().auth, 'verifySession')
      .mockResolvedValue(true)

    await render(<IdleHarness />)

    await vi.advanceTimersByTimeAsync(119_000)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }))
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'b' }))

    expect(verifySpy).toHaveBeenCalledTimes(1)

    await vi.advanceTimersByTimeAsync(2_000)
    expect(assignSpy).not.toHaveBeenCalled()
  })

  it('visibilitychange ke visible menanyakan /api/auth/me dan menunda logout jika masih 200', async () => {
    const verifySpy = vi
      .spyOn(useAuthStore.getState().auth, 'verifySession')
      .mockResolvedValue(true)

    await render(<IdleHarness />)

    await vi.advanceTimersByTimeAsync(119_000)
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'visible',
    })
    document.dispatchEvent(new Event('visibilitychange'))
    await Promise.resolve()

    await vi.advanceTimersByTimeAsync(2_000)
    expect(verifySpy).toHaveBeenCalled()
    expect(assignSpy).not.toHaveBeenCalled()
  })

  it('mematuhi batas idleTimeoutSeconds = 300 dari backend tanpa perubahan kode', async () => {
    useAuthStore.setState((state) => ({
      auth: { ...state.auth, idleTimeoutSeconds: 300 },
    }))

    await render(<IdleHarness />)

    await vi.advanceTimersByTimeAsync(299_000)
    expect(useAuthStore.getState().auth.isAuthenticated()).toBe(true)
    expect(assignSpy).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(1_000)
    expect(assignSpy).toHaveBeenCalledTimes(1)
  })
})
