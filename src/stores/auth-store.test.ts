import { clearCookies } from '@/test-utils/cookies'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import apiClient from '@/lib/api-client'
import type { AuthUser } from './auth-store'

async function importAuthStore() {
  const { useAuthStore } = await import('./auth-store')
  return useAuthStore
}

const sampleUser: AuthUser = {
  userId: '1',
  nama: 'Wibisana Bama',
  email: 'user@example.com',
  sekolahId: 10,
  sekolahNama: 'SMA Negeri 1 SKOOLIA',
  roles: ['ROLE_ADMIN'],
  currentRole: 'admin',
  exp: 1_700_000_000,
}

describe('useAuthStore', () => {
  beforeEach(() => {
    clearCookies()
    vi.resetModules()
    localStorage.clear()
    sessionStorage.clear()
  })

  it('starts with an empty access token when nothing is persisted', async () => {
    const useAuthStore = await importAuthStore()

    expect(useAuthStore.getState().auth.accessToken).toBe('')
    expect(useAuthStore.getState().auth.user).toBeNull()
  })

  it('persists access token so a new store instance reads it back', async () => {
    const useAuthStore = await importAuthStore()
    useAuthStore.getState().auth.setAccessToken('session-token')

    vi.resetModules()
    const useAuthStoreAfterReload = await importAuthStore()

    expect(useAuthStoreAfterReload.getState().auth.accessToken).toBe(
      'session-token'
    )
  })

  it('clears persisted access token when resetAccessToken is used', async () => {
    const useAuthStore = await importAuthStore()
    useAuthStore.getState().auth.setAccessToken('to-clear')
    useAuthStore.getState().auth.resetAccessToken()

    vi.resetModules()
    const useAuthStoreAfterReload = await importAuthStore()

    expect(useAuthStoreAfterReload.getState().auth.accessToken).toBe('')
  })

  it('updates the signed-in user via setUser and syncs with useRoleStore', async () => {
    const useAuthStore = await importAuthStore()
    const { useRoleStore } = await import('./use-role-store')

    useAuthStore.getState().auth.setUser({ ...sampleUser })

    expect(useAuthStore.getState().auth.user).toEqual(sampleUser)
    expect(useRoleStore.getState().userName).toBe(sampleUser.nama)
    expect(useRoleStore.getState().userEmail).toBe(sampleUser.email)
    expect(useRoleStore.getState().schoolName).toBe(sampleUser.sekolahNama)
    expect(useRoleStore.getState().currentRole).toBe(sampleUser.currentRole)
  })

  it('reset clears user and access token and drops persistence', async () => {
    const useAuthStore = await importAuthStore()
    const { useRoleStore } = await import('./use-role-store')
    useAuthStore.getState().auth.setAccessToken('will-be-cleared')
    useAuthStore.getState().auth.setUser({ ...sampleUser })

    useAuthStore.getState().auth.reset()

    expect(useAuthStore.getState().auth.user).toBeNull()
    expect(useAuthStore.getState().auth.accessToken).toBe('')
    expect(useRoleStore.getState().userName).toBe('')
    expect(useRoleStore.getState().userEmail).toBe('')

    vi.resetModules()
    const useAuthStoreAfterReload = await importAuthStore()

    expect(useAuthStoreAfterReload.getState().auth.user).toBeNull()
    expect(useAuthStoreAfterReload.getState().auth.accessToken).toBe('')
  })

  it('mengosongkan keranjang belanja kasir saat auth.reset dan auth.setUser dipanggil (issue #143)', async () => {
    const useAuthStore = await importAuthStore()
    const { useCartStore } = await import('./use-cart-store')

    // Isi keranjang
    useCartStore.getState().addItem({
      id: 99,
      kategoriId: 1,
      nama: 'Item Kasir Lama',
      hargaJual: 10000,
      satuan: 'PORSI',
      fotoUrl: null,
      stokMinimum: 1,
      stokBerjalan: 5,
      aktif: true,
    })
    expect(useCartStore.getState().items).toHaveLength(1)

    // auth.reset harus mengosongkan keranjang
    useAuthStore.getState().auth.reset()
    expect(useCartStore.getState().items).toHaveLength(0)

    // Isi keranjang kembali
    useCartStore.getState().addItem({
      id: 99,
      kategoriId: 1,
      nama: 'Item Kasir Lama',
      hargaJual: 10000,
      satuan: 'PORSI',
      fotoUrl: null,
      stokMinimum: 1,
      stokBerjalan: 5,
      aktif: true,
    })
    expect(useCartStore.getState().items).toHaveLength(1)

    // auth.setUser saat kasir baru login juga harus mengosongkan keranjang
    useAuthStore.getState().auth.setUser({ ...sampleUser, userId: '2', nama: 'Kasir Baru' })
    expect(useCartStore.getState().items).toHaveLength(0)
  })

  it('isAuthenticated mengembalikan false jika token JWT kedaluwarsa (exp lampau)', async () => {
    const useAuthStore = await importAuthStore()
    const expPast = Math.floor(Date.now() / 1000) - 3600 // 1 jam lalu
    const expiredPayload = btoa(JSON.stringify({ exp: expPast, sub: 'user1' }))
    const expiredJwt = `header.${expiredPayload}.signature`

    useAuthStore.getState().auth.setAccessToken(expiredJwt)
    expect(useAuthStore.getState().auth.isAuthenticated()).toBe(false)
  })

  it('isAuthenticated mengembalikan true jika token JWT masih aktif (exp masa depan)', async () => {
    const useAuthStore = await importAuthStore()
    const expFuture = Math.floor(Date.now() / 1000) + 3600 // 1 jam ke depan
    const validPayload = btoa(JSON.stringify({ exp: expFuture, sub: 'user1' }))
    const validJwt = `header.${validPayload}.signature`

    useAuthStore.getState().auth.setAccessToken(validJwt)
    expect(useAuthStore.getState().auth.isAuthenticated()).toBe(true)
  })

  it('signOut memanggil POST /api/auth/cabut dan membersihkan semua token lokal (#219)', async () => {
    const useAuthStore = await importAuthStore()
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValueOnce({
      status: 200,
      data: { code: 200, message: 'Token dicabut' },
    })

    useAuthStore.getState().auth.setAccessToken('active-token-123')
    useAuthStore.getState().auth.setUser({ ...sampleUser })
    sessionStorage.setItem('kantin_token', 'active-token-123')

    await useAuthStore.getState().auth.signOut()

    expect(postSpy).toHaveBeenCalledWith(
      '/api/auth/cabut',
      null,
      expect.objectContaining({ silent: true })
    )
    expect(useAuthStore.getState().auth.accessToken).toBe('')
    expect(useAuthStore.getState().auth.user).toBeNull()
    expect(localStorage.getItem('kantin_token')).toBeNull()
    expect(sessionStorage.getItem('kantin_token')).toBeNull()

    postSpy.mockRestore()
  })

  it('signOut tetap membersihkan token lokal jika server offline atau request cabut gagal (#219)', async () => {
    const useAuthStore = await importAuthStore()
    const postSpy = vi.spyOn(apiClient, 'post').mockRejectedValueOnce(new Error('Network Error'))

    useAuthStore.getState().auth.setAccessToken('active-token-123')
    useAuthStore.getState().auth.setUser({ ...sampleUser })
    sessionStorage.setItem('kantin_token', 'active-token-123')

    await useAuthStore.getState().auth.signOut()

    expect(postSpy).toHaveBeenCalled()
    expect(useAuthStore.getState().auth.accessToken).toBe('')
    expect(useAuthStore.getState().auth.user).toBeNull()
    expect(localStorage.getItem('kantin_token')).toBeNull()
    expect(sessionStorage.getItem('kantin_token')).toBeNull()

    postSpy.mockRestore()
  })

  it('setAccessToken tidak menduplikasi token ke localStorage dan membersihkan sisa lama (SEC-03)', async () => {
    const useAuthStore = await importAuthStore()
    localStorage.setItem('kantin_token', 'stale-legacy-token')

    useAuthStore.getState().auth.setAccessToken('fresh-cookie-token')

    expect(useAuthStore.getState().auth.accessToken).toBe('fresh-cookie-token')
    expect(localStorage.getItem('kantin_token')).toBeNull()
    expect(document.cookie).toContain('kantin_access_token=')
  })

  it('verifySession mengembalikan true saat token masih sah di server (200 OK) (#219)', async () => {
    const useAuthStore = await importAuthStore()
    const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValueOnce({
      status: 200,
      data: {
        code: 200,
        data: { userId: '1', peran: 'ADMIN_SEKOLAH' },
      },
    })

    const expFuture = Math.floor(Date.now() / 1000) + 3600
    const validJwt = `header.${btoa(JSON.stringify({ exp: expFuture }))}.sig`
    useAuthStore.getState().auth.setAccessToken(validJwt)

    const isValid = await useAuthStore.getState().auth.verifySession()

    expect(getSpy).toHaveBeenCalledWith(
      '/api/auth/me',
      expect.objectContaining({ silent: true })
    )
    expect(isValid).toBe(true)

    getSpy.mockRestore()
  })

  it('verifySession menyimpan batas idleTimeoutSeconds dari backend', async () => {
    const useAuthStore = await importAuthStore()
    const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValueOnce({
      status: 200,
      data: {
        code: 200,
        data: { userId: '1', peran: 'PETUGAS', idleTimeoutSeconds: 300 },
      },
    })
    const expFuture = Math.floor(Date.now() / 1000) + 3600
    const validJwt = `header.${btoa(JSON.stringify({ exp: expFuture }))}.sig`
    useAuthStore.getState().auth.setAccessToken(validJwt)

    const isValid = await useAuthStore.getState().auth.verifySession()

    expect(isValid).toBe(true)
    expect(useAuthStore.getState().auth.idleTimeoutSeconds).toBe(300)
    getSpy.mockRestore()
  })

  it('verifySession meneruskan skipIdleActivity ke /api/auth/me saat diminta', async () => {
    const useAuthStore = await importAuthStore()
    const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValueOnce({
      status: 200,
      data: {
        code: 200,
        data: { userId: '1', peran: 'ADMIN_SEKOLAH' },
      },
    })

    const expFuture = Math.floor(Date.now() / 1000) + 3600
    const validJwt = `header.${btoa(JSON.stringify({ exp: expFuture }))}.sig`
    useAuthStore.getState().auth.setAccessToken(validJwt)

    const isValid = await useAuthStore
      .getState()
      .auth.verifySession({ skipIdleActivity: true })

    expect(getSpy).toHaveBeenCalledWith(
      '/api/auth/me',
      expect.objectContaining({
        silent: true,
        skipIdleActivity: true,
      })
    )
    expect(isValid).toBe(true)

    getSpy.mockRestore()
  })

  it('verifySession mengembalikan false dan mereset auth saat token dicabut di server (401) (#219)', async () => {
    const useAuthStore = await importAuthStore()
    const error401 = {
      response: { status: 401, data: { message: 'Token telah dicabut' } },
    }
    const getSpy = vi.spyOn(apiClient, 'get').mockRejectedValueOnce(error401)

    const expFuture = Math.floor(Date.now() / 1000) + 3600
    const validJwt = `header.${btoa(JSON.stringify({ exp: expFuture }))}.sig`
    useAuthStore.getState().auth.setAccessToken(validJwt)
    useAuthStore.getState().auth.setUser({ ...sampleUser })

    const isValid = await useAuthStore.getState().auth.verifySession()

    expect(getSpy).toHaveBeenCalledWith(
      '/api/auth/me',
      expect.objectContaining({ silent: true })
    )
    expect(isValid).toBe(false)
    expect(useAuthStore.getState().auth.accessToken).toBe('')
    expect(useAuthStore.getState().auth.user).toBeNull()

    getSpy.mockRestore()
  })

  it('verifySession tetap mengizinkan sesi jika server offline (network error) tetapi token lokal masih valid (#219)', async () => {
    const useAuthStore = await importAuthStore()
    const networkError = new Error('Network Error') // tidak ada response
    const getSpy = vi.spyOn(apiClient, 'get').mockRejectedValueOnce(networkError)

    const expFuture = Math.floor(Date.now() / 1000) + 3600
    const validJwt = `header.${btoa(JSON.stringify({ exp: expFuture }))}.sig`
    useAuthStore.getState().auth.setAccessToken(validJwt)

    const isValid = await useAuthStore.getState().auth.verifySession()

    expect(isValid).toBe(true)

    getSpy.mockRestore()
  })

  it('useRoleStore default ke null tanpa fallback admin dan auth.reset mengembalikan peran ke null (#237)', async () => {
    const useAuthStore = await importAuthStore()
    const { useRoleStore } = await import('./use-role-store')

    expect(useRoleStore.getState().currentRole).toBeNull()

    useAuthStore.getState().auth.setUser({ ...sampleUser })
    expect(useRoleStore.getState().currentRole).toBe('admin')

    useAuthStore.getState().auth.reset()
    expect(useRoleStore.getState().currentRole).toBeNull()
    expect(useRoleStore.getState().allowedReports).toBeNull()
  })

  it('verifySession merekonsiliasi peran KEPSEK dan laporanDiizinkan dari /api/auth/me di atas stale cache (#237)', async () => {
    const useAuthStore = await importAuthStore()
    const { useRoleStore } = await import('./use-role-store')

    const expFuture = Math.floor(Date.now() / 1000) + 3600
    const validJwt = `header.${btoa(JSON.stringify({ exp: expFuture }))}.sig`
    useAuthStore.getState().auth.setAccessToken(validJwt)
    useAuthStore.getState().auth.setUser({
      ...sampleUser,
      roles: ['ROLE_KEPSEK'],
      currentRole: 'admin' as never,
    })

    const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValueOnce({
      status: 200,
      data: {
        code: 200,
        data: {
          userId: '11',
          nama: 'Kepala Sekolah',
          peran: 'KEPSEK',
          sekolahId: 10,
          idleTimeoutSeconds: 180,
          laporanDiizinkan: ['PENJUALAN', 'REKONSILIASI', 'KERUGIAN_STOK'],
        },
      },
    })

    const isValid = await useAuthStore.getState().auth.verifySession()

    expect(isValid).toBe(true)
    expect(useRoleStore.getState().currentRole).toBe('kepsek')
    expect(useAuthStore.getState().auth.user?.currentRole).toBe('kepsek')
    expect(useRoleStore.getState().allowedReports).toEqual([
      'PENJUALAN',
      'REKONSILIASI',
      'KERUGIAN_STOK',
    ])

    getSpy.mockRestore()
  })

  it('verifySession mempertahankan peran bendahara saat /api/auth/me mengirim TU_SEKOLAH (#237)', async () => {
    const useAuthStore = await importAuthStore()
    const { useRoleStore } = await import('./use-role-store')

    const expFuture = Math.floor(Date.now() / 1000) + 3600
    const validJwt = `header.${btoa(JSON.stringify({ exp: expFuture }))}.sig`
    useAuthStore.getState().auth.setAccessToken(validJwt)
    useAuthStore.getState().auth.setUser({
      ...sampleUser,
      roles: ['ROLE_BENDAHARA'],
      currentRole: 'bendahara',
    })

    const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValueOnce({
      status: 200,
      data: {
        code: 200,
        data: {
          userId: '4',
          nama: 'Bendahara Sekolah',
          peran: 'TU_SEKOLAH',
          sekolahId: 10,
        },
      },
    })

    const isValid = await useAuthStore.getState().auth.verifySession()

    expect(isValid).toBe(true)
    expect(useRoleStore.getState().currentRole).toBe('bendahara')
    expect(useAuthStore.getState().auth.user?.currentRole).toBe('bendahara')

    getSpy.mockRestore()
  })

  it('membersihkan cache react-query saat auth.reset() dipanggil sehingga query lama tidak memakai data sesi sebelumnya (#328)', async () => {
    const useAuthStore = await importAuthStore()
    const { queryClient } = await import('@/lib/query-client')

    queryClient.setQueryData(['siswa', 'saldo'], { saldo: 50000 })
    expect(queryClient.getQueryData(['siswa', 'saldo'])).toEqual({ saldo: 50000 })
    expect(queryClient.getQueryCache().getAll()).toHaveLength(1)

    useAuthStore.getState().auth.reset()

    expect(queryClient.getQueryData(['siswa', 'saldo'])).toBeUndefined()
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0)

    const fetcher = vi.fn().mockResolvedValueOnce({ saldo: 0 })
    const freshData = await queryClient.fetchQuery({
      queryKey: ['siswa', 'saldo'],
      queryFn: fetcher,
      staleTime: 10_000,
    })
    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(freshData).toEqual({ saldo: 0 })
  })

  it('membersihkan cache react-query saat auth.signOut() dipanggil (#328)', async () => {
    const useAuthStore = await importAuthStore()
    const { queryClient } = await import('@/lib/query-client')

    useAuthStore.getState().auth.setAccessToken('active-token')
    queryClient.setQueryData(['auth', 'me'], { userId: '1' })
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValueOnce({ status: 200 })

    await useAuthStore.getState().auth.signOut()

    expect(queryClient.getQueryData(['auth', 'me'])).toBeUndefined()
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0)

    postSpy.mockRestore()
  })

  it('isAuthenticated mendeteksi JWT Base64URL kedaluwarsa yang mengandung - dan _ serta menolak payload rusak', async () => {
    const useAuthStore = await importAuthStore()
    const expPast = Math.floor(Date.now() / 1000) - 3600
    // Payload dengan karakter yang menghasilkan '+' dan '/' pada Base64 standar -> '-' dan '_' pada Base64URL
    const rawJson = JSON.stringify({
      exp: expPast,
      sub: 'user??>>??>>',
      note: '~~~???~~~',
    })
    const base64UrlPayload = btoa(rawJson)
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/g, '')
    expect(base64UrlPayload).toMatch(/[-_]/)

    useAuthStore.getState().auth.setAccessToken(`header.${base64UrlPayload}.sig`)
    expect(useAuthStore.getState().auth.isAuthenticated()).toBe(false)

    // Payload 3-segmen yang rusak juga harus ditolak (false), bukan dianggap valid
    useAuthStore.getState().auth.setAccessToken('header.!!!bukan-base64!!!.sig')
    expect(useAuthStore.getState().auth.isAuthenticated()).toBe(false)
  })

  it('verifySession mempertahankan sesi lokal pada error sementara (503/500/429) dan mereset auth pada 403 agar tidak loop redirect', async () => {
    const useAuthStore = await importAuthStore()
    const expFuture = Math.floor(Date.now() / 1000) + 3600
    const validJwt = `header.${btoa(JSON.stringify({ exp: expFuture }))}.sig`

    // 503 sementara: tetap izinkan sesi lokal, tidak mereset token
    useAuthStore.getState().auth.setAccessToken(validJwt)
    useAuthStore.getState().auth.setUser({ ...sampleUser })
    const get503Spy = vi.spyOn(apiClient, 'get').mockRejectedValueOnce({
      response: { status: 503, data: { message: 'DB sibuk' } },
    })
    expect(await useAuthStore.getState().auth.verifySession()).toBe(true)
    expect(useAuthStore.getState().auth.accessToken).toBe(validJwt)
    get503Spy.mockRestore()

    // 403: reset auth agar /sign-in tidak memantulkan balik ke rute terproteksi
    const get403Spy = vi.spyOn(apiClient, 'get').mockRejectedValueOnce({
      response: { status: 403, data: { message: 'Forbidden' } },
    })
    expect(await useAuthStore.getState().auth.verifySession()).toBe(false)
    expect(useAuthStore.getState().auth.accessToken).toBe('')
    expect(useAuthStore.getState().auth.user).toBeNull()
    get403Spy.mockRestore()
  })

  it('verifySession menduplikasi-ulang (dedup) panggilan paralel agar /api/auth/me hanya dipanggil 1 kali', async () => {
    const useAuthStore = await importAuthStore()
    const expFuture = Math.floor(Date.now() / 1000) + 3600
    const validJwt = `header.${btoa(JSON.stringify({ exp: expFuture }))}.sig`
    useAuthStore.getState().auth.setAccessToken(validJwt)

    let resolveMe: (v: unknown) => void = () => {}
    const pendingMe = new Promise((resolve) => {
      resolveMe = resolve
    })
    const getSpy = vi.spyOn(apiClient, 'get').mockReturnValue(pendingMe as never)

    const p1 = useAuthStore.getState().auth.verifySession()
    const p2 = useAuthStore.getState().auth.verifySession()
    const p3 = useAuthStore.getState().auth.verifySession()

    expect(getSpy).toHaveBeenCalledTimes(1)

    resolveMe({
      status: 200,
      data: { code: 200, data: { userId: '1', peran: 'ADMIN_SEKOLAH' } },
    })

    const results = await Promise.all([p1, p2, p3])
    expect(results).toEqual([true, true, true])
    getSpy.mockRestore()
  })
})
