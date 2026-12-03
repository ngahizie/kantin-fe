import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, type RenderResult } from 'vitest-browser-react'
import { type Locator, userEvent } from 'vitest/browser'
import { LOGIN_LOCKOUT_DEADLINE_KEY, UserAuthForm } from './user-auth-form'
import { resolveUserRole } from '@/lib/role-utils'
import { getRoleHomePath } from '@/stores/use-role-store'

const FORM_MESSAGES = {
  emailEmpty: 'Masukkan username staf.',
  passwordEmpty: 'Masukkan kata sandi staf.',
} as const

const navigate = vi.fn()
const setUserMock = vi.fn()
const setAccessTokenMock = vi.fn()
const resetMock = vi.fn()

vi.mock('@/stores/auth-store', () => ({
  useAuthStore: () => ({
    auth: {
      reset: resetMock,
      setUser: setUserMock,
      setAccessToken: setAccessTokenMock,
    },
  }),
}))

vi.mock('@/lib/api-client', () => {
  const mockClient = {
    post: vi.fn(() =>
      Promise.resolve({
        data: {
          code: 200,
          status: 'SUCCESS',
          message: 'Login berhasil',
          data: {
            token: 'mock-test-token',
            user: {
              id: 1,
              nama: 'Petugas Test',
              email: 'admin@skoolia.id',
              currentRole: 'admin',
              roles: ['ROLE_ADMIN'],
              sekolah: { id: 10, nama: 'SMA Negeri 1 SKOOLIA' },
            },
          },
        },
      })
    ),
  }
  return {
    default: mockClient,
    apiClient: mockClient,
  }
})

vi.mock('@tanstack/react-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@tanstack/react-router')>()
  return {
    ...actual,
    useNavigate: () => navigate,
  }
})

describe('UserAuthForm', () => {
  beforeEach(() => {
    window.localStorage.removeItem(LOGIN_LOCKOUT_DEADLINE_KEY)
  })

  afterEach(() => {
    window.localStorage.removeItem(LOGIN_LOCKOUT_DEADLINE_KEY)
    vi.useRealTimers()
  })

  describe('Rendering without redirectTo', () => {
    let screen: RenderResult
    let emailInput: Locator
    let passwordInput: Locator
    let signInButton: Locator

    beforeEach(async () => {
      vi.clearAllMocks()
      screen = await render(<UserAuthForm />)
      emailInput = screen.getByRole('textbox', { name: /(Username|Email atau Username Staf|Username \/ Email)/i })
      passwordInput = screen.getByLabelText(/^(Kata Sandi|Password)$/i)
      signInButton = screen.getByRole('button', { name: /(^Masuk$|Masuk ke Sistem Kantin)/i })
    })

    it('renders fields and submit button', async () => {
      await expect.element(emailInput).toBeInTheDocument()
      await expect.element(passwordInput).toBeInTheDocument()
      await expect.element(signInButton).toBeInTheDocument()
    })

    it('shows validation messages when submitting empty fields', async () => {
      await userEvent.fill(emailInput, '')
      await userEvent.fill(passwordInput, '')
      await userEvent.click(signInButton)

      await expect
        .element(screen.getByText(FORM_MESSAGES.emailEmpty))
        .toBeInTheDocument()
      await expect
        .element(screen.getByText(FORM_MESSAGES.passwordEmpty))
        .toBeInTheDocument()
    })

    it('rejects passwords shorter than 8 characters per NIST policy (SEC-05)', async () => {
      await userEvent.fill(emailInput, 'admin@skoolia.id')
      await userEvent.fill(passwordInput, 'pass123') // 7 characters
      await userEvent.click(signInButton)

      await expect
        .element(screen.getByText('Kata sandi minimal 8 karakter.'))
        .toBeInTheDocument()
    })

    it('authenticates and navigates to default route on success', async () => {
      await userEvent.fill(emailInput, 'admin@skoolia.id')
      await userEvent.fill(passwordInput, 'password123')

      await userEvent.click(signInButton)

      await vi.waitFor(() => expect(setUserMock).toHaveBeenCalledOnce())
      expect(resetMock).toHaveBeenCalledOnce()
      expect(setUserMock).toHaveBeenCalledWith(
        expect.objectContaining({
          email: 'admin@skoolia.id',
          nama: 'Petugas Test',
          currentRole: 'admin',
        })
      )
      expect(setAccessTokenMock).toHaveBeenCalledOnce()
      expect(setAccessTokenMock).toHaveBeenCalledWith('mock-test-token')

      await vi.waitFor(() =>
        expect(navigate).toHaveBeenCalledWith({ to: '/', replace: true })
      )
    })
  })

  it('navigates directly to role home path even if redirectTo was provided to prevent 403', async () => {
    vi.clearAllMocks()

    const { getByRole, getByLabelText } = await render(
      <UserAuthForm redirectTo='/menu' />
    )

    await userEvent.fill(getByRole('textbox', { name: /(Username|Email atau Username Staf|Username \/ Email)/i }), 'admin@skoolia.id')
    await userEvent.fill(getByLabelText(/^(Kata Sandi|Password)$/i), 'password123')

    await userEvent.click(getByRole('button', { name: /(^Masuk$|Masuk ke Sistem Kantin)/i }))

    await vi.waitFor(() => expect(setUserMock).toHaveBeenCalledOnce())
    expect(resetMock).toHaveBeenCalledOnce()
    expect(setAccessTokenMock).toHaveBeenCalledOnce()

    await vi.waitFor(() =>
      expect(navigate).toHaveBeenCalledWith({
        to: '/',
        replace: true,
      })
    )
  })

  describe('getRoleHomePath helper', () => {
    it('returns /kasir for role kasir and / for other roles', () => {
      expect(getRoleHomePath('kasir')).toBe('/kasir')
      expect(getRoleHomePath('pengelola')).toBe('/')
      expect(getRoleHomePath('tu')).toBe('/')
      expect(getRoleHomePath('bendahara')).toBe('/')
      expect(getRoleHomePath('kepsek')).toBe('/')
      expect(getRoleHomePath('admin')).toBe('/')
    })
  })

  describe('resolveUserRole security helper (SEC-01)', () => {
    it('resolves valid currentRole directly', () => {
      expect(resolveUserRole([], 'kasir')).toBe('kasir')
      expect(resolveUserRole([], 'pengelola')).toBe('pengelola')
      expect(resolveUserRole([], 'kepsek')).toBe('kepsek')
    })

    it('resolves roles array correctly', () => {
      expect(resolveUserRole(['ROLE_ADMIN'])).toBe('admin')
      expect(resolveUserRole(['ROLE_PENGELOLA_KANTIN'])).toBe('pengelola')
      expect(resolveUserRole(['ROLE_PETUGAS_KANTIN'])).toBe('kasir')
      expect(resolveUserRole(['ROLE_TU_SEKOLAH'])).toBe('tu')
      expect(resolveUserRole(['ROLE_BENDAHARA'])).toBe('bendahara')
      expect(resolveUserRole(['ROLE_KEPSEK'])).toBe('kepsek')
    })

    it('throws error when no valid role or roles array is provided (fail-closed)', () => {
      expect(() => resolveUserRole([], undefined)).toThrow(
        'Akun Anda tidak memiliki peran operasional yang valid.'
      )
      expect(() => resolveUserRole(undefined, 'invalid_role')).toThrow(
        'Akun Anda tidak memiliki peran operasional yang valid.'
      )
    })
  })

  describe('Brute-force protection & Lockout (SEC-04)', () => {
    it('locks the form and displays lockout message when 429 Too Many Requests is returned', async () => {
      const { default: apiClient } = await import('@/lib/api-client')
      vi.mocked(apiClient.post).mockRejectedValueOnce({
        response: {
          status: 429,
          data: { message: 'Too Many Requests' },
        },
      })

      const screen = await render(<UserAuthForm />)
      const emailInput = screen.getByRole('textbox', { name: /(Username|Email)/i })
      const passwordInput = screen.getByLabelText(/^(Kata Sandi|Password)$/i)
      const signInButton = screen.getByRole('button', { name: /(^Masuk$|Masuk ke Sistem Kantin)/i })

      await userEvent.fill(emailInput, 'admin@skoolia.id')
      await userEvent.fill(passwordInput, 'password123')
      await userEvent.click(signInButton)

      await expect
        .element(screen.getByRole('alert'))
        .toBeInTheDocument()
      await expect
        .element(screen.getByText(/Terlalu banyak percobaan gagal/i))
        .toBeInTheDocument()
      await expect
        .element(screen.getByRole('button', { name: /Tunggu 30 detik/i }))
        .toBeDisabled()
      expect(window.localStorage.getItem(LOGIN_LOCKOUT_DEADLINE_KEY)).not.toBeNull()
    })

    it('follows Retry-After header from 429 response and stores deadline epoch ms', async () => {
      vi.useFakeTimers()
      const baseNow = 1_700_000_000_000
      vi.setSystemTime(baseNow)

      const { default: apiClient } = await import('@/lib/api-client')
      vi.mocked(apiClient.post).mockRejectedValueOnce({
        response: {
          status: 429,
          headers: { 'retry-after': '45' },
          data: { message: 'Too Many Requests' },
        },
      })

      const screen = await render(<UserAuthForm />)
      await userEvent.fill(screen.getByRole('textbox', { name: /(Username|Email)/i }), 'admin@skoolia.id')
      await userEvent.fill(screen.getByLabelText(/^(Kata Sandi|Password)$/i), 'password123')
      await userEvent.click(screen.getByRole('button', { name: /(^Masuk$|Masuk ke Sistem Kantin)/i }))

      await expect
        .element(screen.getByRole('button', { name: /Tunggu 45 detik/i }))
        .toBeDisabled()
      expect(window.localStorage.getItem(LOGIN_LOCKOUT_DEADLINE_KEY)).toBe(
        String(baseNow + 45_000)
      )
      await screen.unmount()
      vi.useRealTimers()
    })

    it('locks the form for 30 seconds after 5 consecutive failed attempts', async () => {
      vi.useFakeTimers()
      const baseNow = 1_700_000_000_000
      vi.setSystemTime(baseNow)

      const { default: apiClient } = await import('@/lib/api-client')
      vi.mocked(apiClient.post).mockRejectedValue({
        response: {
          status: 401,
          data: { message: 'Username atau password salah' },
        },
      })

      const screen = await render(<UserAuthForm />)
      const emailInput = screen.getByRole('textbox', { name: /(Username|Email)/i })
      const passwordInput = screen.getByLabelText(/^(Kata Sandi|Password)$/i)
      const signInButton = screen.getByRole('button', { name: /(^Masuk$|Masuk ke Sistem Kantin)/i })

      await userEvent.fill(emailInput, 'admin@skoolia.id')
      await userEvent.fill(passwordInput, 'salah1234')

      for (let i = 0; i < 4; i += 1) {
        await userEvent.click(signInButton)
        await expect.element(signInButton).toBeEnabled()
      }

      await userEvent.click(signInButton)

      await expect
        .element(screen.getByRole('button', { name: /Tunggu 30 detik/i }))
        .toBeDisabled()
      await expect
        .element(screen.getByRole('alert'))
        .toHaveTextContent(/30 detik/i)
      expect(window.localStorage.getItem(LOGIN_LOCKOUT_DEADLINE_KEY)).toBe(
        String(baseNow + 30_000)
      )
      await screen.unmount()
      vi.useRealTimers()
    })

    it('persists remaining lockout countdown across remount (refresh) using storage deadline', async () => {
      vi.useFakeTimers()
      const baseNow = 1_700_000_000_000
      vi.setSystemTime(baseNow)

      const { default: apiClient } = await import('@/lib/api-client')
      vi.mocked(apiClient.post).mockRejectedValueOnce({
        response: {
          status: 429,
          headers: { 'Retry-After': '30' },
          data: { message: 'Too Many Requests' },
        },
      })

      const firstMount = await render(<UserAuthForm />)
      await userEvent.fill(firstMount.getByRole('textbox', { name: /(Username|Email)/i }), 'admin@skoolia.id')
      await userEvent.fill(firstMount.getByLabelText(/^(Kata Sandi|Password)$/i), 'password123')
      await userEvent.click(firstMount.getByRole('button', { name: /(^Masuk$|Masuk ke Sistem Kantin)/i }))

      await expect
        .element(firstMount.getByRole('button', { name: /Tunggu 30 detik/i }))
        .toBeDisabled()

      await firstMount.unmount()

      // Simulasikan 12 detik berlalu sebelum halaman di-refresh
      vi.setSystemTime(baseNow + 12_000)

      const remounted = await render(<UserAuthForm />)
      await expect
        .element(remounted.getByRole('alert'))
        .toHaveTextContent(/18 detik/i)
      await expect
        .element(remounted.getByRole('button', { name: /Tunggu 18 detik/i }))
        .toBeDisabled()
      await remounted.unmount()
      vi.useRealTimers()
    })

    it('rejects submit before deadline and accepts submit after deadline without refresh', async () => {
      vi.useFakeTimers()
      const baseNow = 1_700_000_000_000
      vi.setSystemTime(baseNow)
      window.localStorage.setItem(
        LOGIN_LOCKOUT_DEADLINE_KEY,
        String(baseNow + 5_000)
      )

      const { default: apiClient } = await import('@/lib/api-client')
      vi.mocked(apiClient.post).mockClear()
      vi.mocked(apiClient.post).mockResolvedValueOnce({
        data: {
          code: 200,
          status: 'SUCCESS',
          message: 'Login berhasil',
          data: {
            token: 'mock-test-token',
            user: {
              id: 1,
              nama: 'Petugas Test',
              email: 'admin@skoolia.id',
              currentRole: 'admin',
              roles: ['ROLE_ADMIN'],
              sekolah: { id: 10, nama: 'SMA Negeri 1 SKOOLIA' },
            },
          },
        },
      })

      const screen = await render(<UserAuthForm />)
      const lockedButton = screen.getByRole('button', { name: /Tunggu 5 detik/i })
      await expect.element(lockedButton).toBeDisabled()

      // Paksa dispatch submit sebelum deadline lewat: harus tetap ditolak di onSubmit
      const formEl = screen.container.querySelector('form')
      expect(formEl).not.toBeNull()
      formEl!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
      await vi.advanceTimersByTimeAsync(50)
      expect(apiClient.post).not.toHaveBeenCalled()

      // Majukan waktu melewati deadline -> tombol kembali aktif tanpa refresh & storage dibersihkan
      await vi.advanceTimersByTimeAsync(5_250)

      const activeButton = screen.getByRole('button', { name: /^Masuk$/i })
      await expect.element(activeButton).toBeEnabled()
      expect(window.localStorage.getItem(LOGIN_LOCKOUT_DEADLINE_KEY)).toBeNull()

      await userEvent.fill(screen.getByRole('textbox', { name: /(Username|Email)/i }), 'admin@skoolia.id')
      await userEvent.fill(screen.getByLabelText(/^(Kata Sandi|Password)$/i), 'password123')
      await userEvent.click(activeButton)

      await vi.waitFor(() => expect(apiClient.post).toHaveBeenCalledOnce())
      expect(window.localStorage.getItem(LOGIN_LOCKOUT_DEADLINE_KEY)).toBeNull()
      await screen.unmount()
      vi.useRealTimers()
    })

    it('clears persisted lockout deadline on successful login', async () => {
      const { default: apiClient } = await import('@/lib/api-client')
      vi.mocked(apiClient.post).mockClear()
      vi.mocked(apiClient.post).mockResolvedValueOnce({
        data: {
          code: 200,
          status: 'SUCCESS',
          message: 'Login berhasil',
          data: {
            token: 'mock-test-token',
            user: {
              id: 1,
              nama: 'Petugas Test',
              email: 'admin@skoolia.id',
              currentRole: 'admin',
              roles: ['ROLE_ADMIN'],
              sekolah: { id: 10, nama: 'SMA Negeri 1 SKOOLIA' },
            },
          },
        },
      })

      const screen = await render(<UserAuthForm />)
      // Simulasikan sisa deadline yang baru saja kedaluwarsa masih tertinggal di storage
      window.localStorage.setItem(
        LOGIN_LOCKOUT_DEADLINE_KEY,
        String(Date.now() - 1_000)
      )

      await userEvent.fill(screen.getByRole('textbox', { name: /(Username|Email)/i }), 'admin@skoolia.id')
      await userEvent.fill(screen.getByLabelText(/^(Kata Sandi|Password)$/i), 'password123')
      await userEvent.click(screen.getByRole('button', { name: /(^Masuk$|Masuk ke Sistem Kantin)/i }))

      await vi.waitFor(() => expect(apiClient.post).toHaveBeenCalledOnce())
      await vi.waitFor(() =>
        expect(window.localStorage.getItem(LOGIN_LOCKOUT_DEADLINE_KEY)).toBeNull()
      )
    })

    it('mensinkronkan lockout lintas tab (tab baru terkunci, selesai/login di tab A melepas tab B, dan fallback bila localStorage diblokir)', async () => {
      vi.useFakeTimers()
      const baseNow = 1_700_000_000_000
      vi.setSystemTime(baseNow)

      const { default: apiClient } = await import('@/lib/api-client')
      vi.mocked(apiClient.post).mockReset()
      vi.mocked(apiClient.post).mockRejectedValueOnce({
        response: {
          status: 429,
          headers: { 'retry-after': '20' },
          data: { message: 'Too Many Requests' },
        },
      })

      // Tab A dan Tab B terbuka bersamaan
      const screen = await render(
        <>
          <div data-testid='tab-a'>
            <UserAuthForm />
          </div>
          <div data-testid='tab-b'>
            <UserAuthForm />
          </div>
        </>
      )
      const tabA = screen.getByTestId('tab-a')
      const tabB = screen.getByTestId('tab-b')

      await userEvent.fill(tabA.getByRole('textbox', { name: /(Username|Email)/i }), 'admin@skoolia.id')
      await userEvent.fill(tabA.getByLabelText(/^(Kata Sandi|Password)$/i), 'password123')
      await userEvent.click(tabA.getByRole('button', { name: /(^Masuk$|Masuk ke Sistem Kantin)/i }))

      // Tab A & Tab B langsung terkunci dengan countdown 20 detik
      await expect
        .element(tabA.getByRole('button', { name: /Tunggu 20 detik/i }))
        .toBeDisabled()
      await expect
        .element(tabB.getByRole('button', { name: /Tunggu 20 detik/i }))
        .toBeDisabled()

      // Simulasikan storage event penghapusan (mis. login berhasil di tab lain) -> Tab B ikut aktif
      window.localStorage.removeItem(LOGIN_LOCKOUT_DEADLINE_KEY)
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: LOGIN_LOCKOUT_DEADLINE_KEY,
          newValue: null,
        })
      )

      await expect
        .element(tabB.getByRole('button', { name: /^Masuk$/i }))
        .toBeEnabled()

      // Simulasikan localStorage diblokir saat menerima 429 -> form tetap terkunci di memori
      const setItemSpy = vi
        .spyOn(Storage.prototype, 'setItem')
        .mockImplementation(() => {
          throw new Error('QuotaExceededError')
        })

      vi.mocked(apiClient.post).mockRejectedValueOnce({
        response: {
          status: 429,
          headers: { 'retry-after': '15' },
          data: { message: 'Too Many Requests' },
        },
      })

      await userEvent.fill(tabB.getByRole('textbox', { name: /(Username|Email)/i }), 'admin@skoolia.id')
      await userEvent.fill(tabB.getByLabelText(/^(Kata Sandi|Password)$/i), 'password123')
      await userEvent.click(tabB.getByRole('button', { name: /(^Masuk$|Masuk ke Sistem Kantin)/i }))

      await expect
        .element(tabB.getByRole('button', { name: /Tunggu 15 detik/i }))
        .toBeDisabled()

      setItemSpy.mockRestore()
      await screen.unmount()
      vi.useRealTimers()
    })
  })
})
