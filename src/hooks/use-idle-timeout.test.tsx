import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { userEvent } from 'vitest/browser'
import { toast } from 'sonner'
import { IdleTimeoutDialog } from '@/components/idle-timeout-dialog'
import { Toaster } from '@/components/ui/sonner'
import {
  clearSharedIdleActivityAt,
  IDLE_LAST_ACTIVITY_STORAGE_KEY,
  idleRedirect,
  writeSharedIdleActivityAt,
} from '@/lib/idle-timeout'
import { useAuthStore } from '@/stores/auth-store'
import { useCartStore } from '@/stores/use-cart-store'
import { useIdleDialogStore } from '@/stores/use-idle-dialog-store'
import { ROLE_CONFIGS, useRoleStore } from '@/stores/use-role-store'
import { useIdleTimeout } from './use-idle-timeout'

function IdleHarness() {
  useIdleTimeout()
  return (
    <>
      <div data-testid='export-review-scroll' style={{ overflow: 'auto', height: 100 }}>
        <div style={{ height: 500 }}>Review Ekspor</div>
      </div>
      <IdleTimeoutDialog />
    </>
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
    clearSharedIdleActivityAt()
    useIdleDialogStore.getState().closeDialog()

    const { auth } = useAuthStore.getState()
    auth.setAccessToken(makeValidJwt())
    useRoleStore.getState().setRole('kasir')
    useRoleStore.getState().setUserName('Siti Aminah')
    useAuthStore.setState((state) => ({
      auth: {
        ...state.auth,
        idleTimeoutSeconds: 120,
        user: {
          userId: 10,
          username: 'kasir1',
          nama: 'Siti Aminah',
          email: 'kasir1@skoolia.id',
          sekolahId: 1,
          sekolahNama: 'SMP Skoolia',
          roles: ['ROLE_PETUGAS_KANTIN'],
          currentRole: 'kasir',
        },
      },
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
    toast.dismiss()
    clearSharedIdleActivityAt()
    useIdleDialogStore.getState().closeDialog()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('belum logout pada detik ke-119 dan menampilkan pop-up dialog peran kasir pada detik ke-120 lalu redirect setelah konfirmasi', async () => {
    const warningSpy = vi.spyOn(toast, 'warning').mockImplementation(() => '')

    const screen = await render(<IdleHarness />)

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
    // Belum redirect sebelum konfirmasi Masuk Kembali
    expect(assignSpy).not.toHaveBeenCalled()

    const dialog = screen.getByRole('dialog')
    await expect.element(dialog).toBeInTheDocument()
    await expect
      .element(screen.getByRole('heading', { name: 'Sesi Berakhir' }))
      .toBeInTheDocument()
    await expect
      .element(
        screen.getByText(
          `Sesi berakhir karena terlalu lama tidak ada aktivitas. Perangkat ini sebelumnya dipegang oleh Siti Aminah sebagai ${ROLE_CONFIGS.kasir.label}. Silakan masuk kembali.`
        )
      )
      .toBeInTheDocument()

    // Tombol fokus dan bisa diaktifkan (Enter/klik)
    const confirmBtn = screen.getByRole('button', { name: 'Masuk Kembali' })
    await expect.element(confirmBtn).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    expect(assignSpy).toHaveBeenCalledTimes(1)
    expect(useIdleDialogStore.getState().open).toBe(false)
  })

  it('menampilkan peran bendahara sebelum reset dan mencegah dialog ganda saat timer + 401 terjadi bersamaan', async () => {
    useRoleStore.getState().setRole('bendahara')
    useRoleStore.getState().setUserName('Budi Santoso')
    useAuthStore.setState((state) => ({
      auth: {
        ...state.auth,
        user: {
          userId: 22,
          username: 'bendahara1',
          nama: 'Budi Santoso',
          email: 'bendahara@skoolia.id',
          sekolahId: 1,
          sekolahNama: 'SMP Skoolia',
          roles: ['ROLE_BENDAHARA'],
          currentRole: 'bendahara',
        },
      },
    }))

    const screen = await render(<IdleHarness />)

    await vi.advanceTimersByTimeAsync(120_000)
    expect(useIdleDialogStore.getState().open).toBe(true)
    expect(useIdleDialogStore.getState().roleLabel).toBe(ROLE_CONFIGS.bendahara.label)

    // Simulasikan pemicu kedua (misal dari interceptor 401 bersamaan) — tidak mengubah dialog atau membuat dialog ganda
    useIdleDialogStore.getState().openDialog('Admin Fallback', ROLE_CONFIGS.admin.label)
    expect(screen.getByRole('dialog').elements()).toHaveLength(1)
    await expect
      .element(
        screen.getByText(
          `Sesi berakhir karena terlalu lama tidak ada aktivitas. Perangkat ini sebelumnya dipegang oleh Budi Santoso sebagai ${ROLE_CONFIGS.bendahara.label}. Silakan masuk kembali.`
        )
      )
      .toBeInTheDocument()
  })

  it('logout manual lewat signOut tidak memunculkan dialog idle', async () => {
    await render(<IdleHarness />)

    await useAuthStore.getState().auth.signOut()
    expect(useIdleDialogStore.getState().open).toBe(false)
    expect(assignSpy).not.toHaveBeenCalled()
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
    expect(verifySpy).toHaveBeenCalledWith()

    await vi.advanceTimersByTimeAsync(2_000)
    expect(assignSpy).not.toHaveBeenCalled()
  })

  it('visibilitychange ke visible tanpa aktivitas tidak mereset countdown meski /api/auth/me menjawab 200', async () => {
    const verifySpy = vi
      .spyOn(useAuthStore.getState().auth, 'verifySession')
      .mockResolvedValue(true)

    await render(<IdleHarness />)

    // Pindah tab berkali-kali hingga detik ke-119 tanpa aktivitas pengguna
    await vi.advanceTimersByTimeAsync(60_000)
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'hidden',
    })
    document.dispatchEvent(new Event('visibilitychange'))

    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'visible',
    })
    document.dispatchEvent(new Event('visibilitychange'))
    await Promise.resolve()

    await vi.advanceTimersByTimeAsync(59_000)
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'visible',
    })
    document.dispatchEvent(new Event('visibilitychange'))
    await Promise.resolve()

    expect(verifySpy).toHaveBeenCalledTimes(2)
    expect(verifySpy).toHaveBeenNthCalledWith(1, { skipIdleActivity: true })
    expect(verifySpy).toHaveBeenNthCalledWith(2, { skipIdleActivity: true })
    expect(useAuthStore.getState().auth.isAuthenticated()).toBe(true)
    expect(useIdleDialogStore.getState().open).toBe(false)

    // Detik ke-120: countdown tidak ter-reset, dialog idle tetap muncul
    await vi.advanceTimersByTimeAsync(1_000)
    expect(useIdleDialogStore.getState().open).toBe(true)
    expect(useAuthStore.getState().auth.accessToken).toBe('')
  })

  it('saat mode offline / endpoint /api/auth/me gagal, visibilitychange tidak mereset countdown lokal dan tetap logout di batas waktu', async () => {
    const verifySpy = vi
      .spyOn(useAuthStore.getState().auth, 'verifySession')
      .mockImplementation(async () => useAuthStore.getState().auth.isAuthenticated())

    await render(<IdleHarness />)

    await vi.advanceTimersByTimeAsync(119_000)
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'visible',
    })
    document.dispatchEvent(new Event('visibilitychange'))
    await Promise.resolve()

    expect(verifySpy).toHaveBeenCalled()
    expect(useIdleDialogStore.getState().open).toBe(false)

    await vi.advanceTimersByTimeAsync(1_000)
    expect(useIdleDialogStore.getState().open).toBe(true)
    expect(useAuthStore.getState().auth.accessToken).toBe('')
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
    expect(useIdleDialogStore.getState().open).toBe(true)
    expect(assignSpy).not.toHaveBeenCalled()
  })

  it('mempertahankan popup dialog setelah timeout tanpa auto-close meski Escape ditekan atau waktu berlalu lama', async () => {
    const screen = await render(<IdleHarness />)

    await vi.advanceTimersByTimeAsync(120_000)
    await expect.element(screen.getByRole('dialog')).toBeInTheDocument()
    expect(useIdleDialogStore.getState().open).toBe(true)

    // Tekan Escape tidak boleh menutup dialog idle
    await userEvent.keyboard('{Escape}')
    // Maju 10 menit tambahan untuk memastikan tidak ada timer auto-close/auto-redirect
    await vi.advanceTimersByTimeAsync(600_000)

    await expect.element(screen.getByRole('dialog')).toBeInTheDocument()
    expect(useIdleDialogStore.getState().open).toBe(true)
    expect(assignSpy).not.toHaveBeenCalled()

    // Dialog baru tertutup setelah tombol Masuk Kembali ditekan
    await userEvent.click(screen.getByRole('button', { name: 'Masuk Kembali' }))
    expect(useIdleDialogStore.getState().open).toBe(false)
    expect(assignSpy).toHaveBeenCalledTimes(1)
  })

  it('aktivitas dari tab lain via localStorage menunda logout di tab yang diam sehingga tidak memutus sesi aktif tab lain', async () => {
    await render(<IdleHarness />)

    // Tab ini diam selama 115 detik (mendekati batas 120 detik)
    await vi.advanceTimersByTimeAsync(115_000)
    expect(useAuthStore.getState().auth.isAuthenticated()).toBe(true)

    // Simulasikan aktivitas pengguna di tab lain pada detik ke-115
    const aktivitasTabLain = Date.now()
    writeSharedIdleActivityAt(aktivitasTabLain)
    window.dispatchEvent(
      new StorageEvent('storage', {
        key: IDLE_LAST_ACTIVITY_STORAGE_KEY,
        newValue: String(aktivitasTabLain),
      })
    )

    // Majukan 10 detik (total 125 detik di tab diam, tapi baru 10 detik sejak aktivitas tab lain)
    await vi.advanceTimersByTimeAsync(10_000)
    expect(useAuthStore.getState().auth.isAuthenticated()).toBe(true)
    expect(useIdleDialogStore.getState().open).toBe(false)
    expect(assignSpy).not.toHaveBeenCalled()

    // Setelah benar-benar 120 detik tanpa aktivitas di semua tab, barulah dialog timeout muncul
    await vi.advanceTimersByTimeAsync(110_000)
    expect(useIdleDialogStore.getState().open).toBe(true)
    expect(useAuthStore.getState().auth.accessToken).toBe('')
  })

  it('menutup notifikasi peringatan idle otomatis setelah 15 detik, saat ada aktivitas kembali, dan saat sesi berakhir/unmount', async () => {
    const warningSpy = vi.spyOn(toast, 'warning').mockImplementation(() => 'idle-session-warning')
    const dismissSpy = vi.spyOn(toast, 'dismiss').mockImplementation(() => 'idle-session-warning')

    const screen = await render(<IdleHarness />)

    // Masuk masa peringatan (sisa 60 detik)
    await vi.advanceTimersByTimeAsync(60_000)
    expect(warningSpy).toHaveBeenCalledWith(
      'Sesi akan berakhir dalam 60 detik. Gerakkan mouse atau tekan tombol untuk tetap masuk.',
      expect.objectContaining({
        id: 'idle-session-warning',
        duration: 15_000,
      })
    )
    expect(dismissSpy).not.toHaveBeenCalled()

    // Fallback timer menutup paksa tepat setelah 15 detik
    await vi.advanceTimersByTimeAsync(15_000)
    expect(dismissSpy).toHaveBeenCalledWith('idle-session-warning')

    // Aktivitas pengguna mereset status; bila nanti idle lagi, notifikasi memakai ID tunggal yang sama dan langsung ditutup saat aktivitas baru muncul
    dismissSpy.mockClear()
    warningSpy.mockClear()
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }))

    await vi.advanceTimersByTimeAsync(60_000)
    expect(warningSpy).toHaveBeenCalledTimes(1)
    expect(dismissSpy).not.toHaveBeenCalled()

    // Aktivitas mouse >= 10px saat peringatan masih tampil langsung menutup notifikasi
    window.dispatchEvent(new PointerEvent('pointermove', { clientX: 200, clientY: 200 }))
    expect(dismissSpy).toHaveBeenCalledWith('idle-session-warning')

    // Simulasikan tab tidur/ter-throttle hingga sisa 10 detik lalu mencapai expired: notifikasi harus menutup dan tidak tertinggal di belakang dialog
    dismissSpy.mockClear()
    warningSpy.mockClear()
    vi.setSystemTime(Date.now() + 109_000)
    await vi.advanceTimersByTimeAsync(1_000)
    expect(warningSpy).toHaveBeenCalledWith(
      'Sesi akan berakhir dalam 10 detik. Gerakkan mouse atau tekan tombol untuk tetap masuk.',
      expect.objectContaining({
        id: 'idle-session-warning',
        duration: 10_000,
      })
    )
    await vi.advanceTimersByTimeAsync(10_000)
    expect(useIdleDialogStore.getState().open).toBe(true)
    expect(dismissSpy).toHaveBeenCalledWith('idle-session-warning')

    await screen.unmount()
  })

  it('menghilangkan elemen toast Sonner dari DOM setelah durasi auto-close meski pointer sempat hover di atas toast', async () => {
    const screen = await render(
      <>
        <IdleHarness />
        <Toaster duration={5000} />
      </>
    )

    // Munculkan toast peringatan pada sisa 60 detik
    await vi.advanceTimersByTimeAsync(60_000)
    await vi.advanceTimersByTimeAsync(50)

    await expect
      .element(screen.getByText(/Sesi akan berakhir dalam 60 detik\./))
      .toBeInTheDocument()

    // Simulasikan kursor berhenti di atas kontainer toast (expanded=true mem-pause timer internal Sonner)
    const toastList = screen.container.querySelector('[data-sonner-toaster]')
    toastList?.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }))
    toastList?.dispatchEvent(new MouseEvent('mousemove', { bubbles: true }))

    // Lewati 15 detik + animasi unmount Sonner (200ms): fallback timer memastikan toast tetap hilang dari DOM
    await vi.advanceTimersByTimeAsync(15_500)
    expect(screen.container.textContent).not.toContain('Sesi akan berakhir dalam 60 detik.')
  })
})
