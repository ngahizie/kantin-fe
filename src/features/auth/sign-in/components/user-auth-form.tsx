import { useState, useEffect } from 'react'
import { z } from 'zod'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useNavigate } from '@tanstack/react-router'
import { Loader2, LogIn, ShieldAlert } from 'lucide-react'
import { toast } from 'sonner'
import { useAuthStore, type AuthUser } from '@/stores/auth-store'
import apiClient from '@/lib/api-client'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { PasswordInput } from '@/components/password-input'
import { resolveUserRole } from '@/lib/role-utils'
import { ROLE_CONFIGS, getRoleHomePath, type UserRole } from '@/stores/use-role-store'

export const LOGIN_LOCKOUT_DEADLINE_KEY = 'kantin_login_lockout_until'
const LOGIN_LOCKOUT_CHANNEL = 'kantin_login_lockout_channel'
const DEFAULT_LOCKOUT_SECONDS = 30
const MAX_FAILED_ATTEMPTS = 5
const LOCKOUT_TICK_INTERVAL_MS = 250

interface LockoutSyncMessage {
  type: 'LOCKOUT_UPDATED' | 'LOCKOUT_CLEARED'
  deadlineMs: number | null
}

function computeRemainingSeconds(deadlineMs: number | null, now = Date.now()): number {
  if (!deadlineMs || !Number.isFinite(deadlineMs)) return 0
  const diffMs = deadlineMs - now
  if (diffMs <= 0) return 0
  return Math.ceil(diffMs / 1000)
}

function readLockoutDeadline(now = Date.now()): number | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(LOGIN_LOCKOUT_DEADLINE_KEY)
    if (!raw) return null
    const parsed = Number(raw)
    if (!Number.isFinite(parsed) || parsed <= now) {
      window.localStorage.removeItem(LOGIN_LOCKOUT_DEADLINE_KEY)
      return null
    }
    return parsed
  } catch {
    return null
  }
}

function broadcastLockoutChange(deadlineMs: number | null): void {
  if (typeof BroadcastChannel === 'undefined') return
  try {
    const channel = new BroadcastChannel(LOGIN_LOCKOUT_CHANNEL)
    const msg: LockoutSyncMessage =
      deadlineMs === null
        ? { type: 'LOCKOUT_CLEARED', deadlineMs: null }
        : { type: 'LOCKOUT_UPDATED', deadlineMs }
    channel.postMessage(msg)
    channel.close()
  } catch {
    // Abaikan jika BroadcastChannel tidak didukung atau dibatasi
  }
}

function persistLockoutDeadline(deadlineMs: number | null): void {
  if (typeof window === 'undefined') return
  try {
    if (deadlineMs === null) {
      window.localStorage.removeItem(LOGIN_LOCKOUT_DEADLINE_KEY)
    } else {
      window.localStorage.setItem(LOGIN_LOCKOUT_DEADLINE_KEY, String(deadlineMs))
    }
  } catch {
    // Abaikan kegagalan akses localStorage pada lingkungan terbatas; state memori tetap aktif
  }
  broadcastLockoutChange(deadlineMs)
}

function createLockoutSnapshot(durationSeconds: number): {
  now: number
  deadline: number
} {
  const now = Date.now()
  const deadline = now + durationSeconds * 1000
  persistLockoutDeadline(deadline)
  return { now, deadline }
}

function evaluateSubmitLockout(stateDeadline: number | null): {
  blocked: boolean
  now: number
  activeDeadline: number | null
} {
  const now = Date.now()
  const activeDeadline =
    stateDeadline && stateDeadline > now
      ? stateDeadline
      : readLockoutDeadline(now)
  const blocked = Boolean(activeDeadline && now < activeDeadline)
  return { blocked, now, activeDeadline }
}

function parseRetryAfterSeconds(headers: unknown, now = Date.now()): number | null {
  if (!headers || typeof headers !== 'object') return null

  let rawValue: unknown
  const axiosHeaders = headers as { get?: (name: string) => unknown }
  if (typeof axiosHeaders.get === 'function') {
    rawValue = axiosHeaders.get('retry-after') ?? axiosHeaders.get('Retry-After')
  }

  if (rawValue === undefined || rawValue === null) {
    const record = headers as Record<string, unknown>
    const matchedKey = Object.keys(record).find(
      (key) => key.toLowerCase() === 'retry-after'
    )
    if (matchedKey) {
      rawValue = record[matchedKey]
    }
  }

  if (rawValue === undefined || rawValue === null) return null

  const normalized = Array.isArray(rawValue) ? rawValue[0] : rawValue
  const str = String(normalized).trim()
  if (!str) return null

  if (/^\d+$/.test(str)) {
    const parsed = Number.parseInt(str, 10)
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null
  }

  const parsedDate = Date.parse(str)
  if (Number.isFinite(parsedDate)) {
    const diffSeconds = Math.ceil((parsedDate - now) / 1000)
    return diffSeconds > 0 ? diffSeconds : null
  }

  return null
}

const formSchema = z.object({
  email: z
    .string()
    .min(1, 'Masukkan username staf.'),
  password: z
    .string()
    .min(1, 'Masukkan kata sandi staf.')
    .min(8, 'Kata sandi minimal 8 karakter.'),
})

type FormValues = z.infer<typeof formSchema>

interface UserAuthFormProps extends React.HTMLAttributes<HTMLFormElement> {
  redirectTo?: string
}

interface LoginResponseData {
  token: string
  user: {
    id: number | string
    nama: string
    email: string
    currentRole?: UserRole
    roles: string[]
    sekolah?: {
      id: number
      nama: string
    }
  }
}

export function UserAuthForm({
  className,
  redirectTo,
  ...props
}: UserAuthFormProps) {
  const [isLoading, setIsLoading] = useState(false)
  const [failedAttempts, setFailedAttempts] = useState(0)
  const [lockoutDeadline, setLockoutDeadline] = useState<number | null>(() =>
    readLockoutDeadline()
  )
  const [nowMs, setNowMs] = useState<number>(() => Date.now())
  const navigate = useNavigate()
  const { auth } = useAuthStore()

  const lockoutSeconds = computeRemainingSeconds(lockoutDeadline, nowMs)

  function clearLockout() {
    persistLockoutDeadline(null)
    setLockoutDeadline(null)
    setFailedAttempts(0)
  }

  function activateLockout(durationSeconds: number) {
    const { now, deadline } = createLockoutSnapshot(durationSeconds)
    setNowMs(now)
    setLockoutDeadline(deadline)
    setFailedAttempts(0)
  }

  useEffect(() => {
    const syncFromStorage = () => {
      const currentNow = Date.now()
      const nextDeadline = readLockoutDeadline(currentNow)
      setNowMs(currentNow)
      setLockoutDeadline(nextDeadline)
      if (!nextDeadline) {
        setFailedAttempts(0)
      }
    }

    const handleStorage = (e: StorageEvent) => {
      if (e.key !== null && e.key !== LOGIN_LOCKOUT_DEADLINE_KEY) return
      syncFromStorage()
    }

    window.addEventListener('storage', handleStorage)

    let channel: BroadcastChannel | null = null
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        channel = new BroadcastChannel(LOGIN_LOCKOUT_CHANNEL)
        channel.onmessage = (event: MessageEvent<LockoutSyncMessage>) => {
          const msg = event.data
          if (!msg) return
          const currentNow = Date.now()
          if (msg.type === 'LOCKOUT_CLEARED' || !msg.deadlineMs || msg.deadlineMs <= currentNow) {
            setNowMs(currentNow)
            setLockoutDeadline(null)
            setFailedAttempts(0)
          } else if (msg.type === 'LOCKOUT_UPDATED') {
            setNowMs(currentNow)
            setLockoutDeadline(msg.deadlineMs)
            setFailedAttempts(0)
          }
        }
      } catch {
        channel = null
      }
    }

    return () => {
      window.removeEventListener('storage', handleStorage)
      channel?.close()
    }
  }, [])

  useEffect(() => {
    if (!lockoutDeadline) return

    const syncClock = () => {
      const currentNow = Date.now()
      setNowMs(currentNow)
      if (currentNow >= lockoutDeadline) {
        persistLockoutDeadline(null)
        setLockoutDeadline(null)
        setFailedAttempts(0)
      }
    }

    const timer = window.setInterval(syncClock, LOCKOUT_TICK_INTERVAL_MS)
    document.addEventListener('visibilitychange', syncClock)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', syncClock)
    }
  }, [lockoutDeadline])

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  })

  async function onSubmit(data: FormValues) {
    const { blocked, now, activeDeadline } = evaluateSubmitLockout(lockoutDeadline)
    if (blocked && activeDeadline) {
      setNowMs(now)
      setLockoutDeadline(activeDeadline)
      return
    }

    if (lockoutDeadline && now >= lockoutDeadline) {
      clearLockout()
    }

    setIsLoading(true)

    try {
      // Bersihkan sisa token/sesi usang sebelum mengirim permintaan login baru
      auth.reset()

      const defaultSekolahId = Number(import.meta.env.VITE_DEFAULT_SEKOLAH_ID) || 10
      const loginPayload: Record<string, unknown> = {
        email: data.email,
        username: data.email,
        password: data.password,
      }
      if (defaultSekolahId) {
        loginPayload.sekolah_id = defaultSekolahId
      }

      const response = await apiClient.post<{
        code: number
        status: string
        message: string
        data: LoginResponseData
      }>('/api/v1/auth/login', loginPayload)

      const resData = response.data?.data
      if (!resData || !resData.token) {
        throw new Error('Respon login tidak memuat token otentikasi')
      }

      // Reset hitungan percobaan gagal dan hapus deadline lockout saat login berhasil
      clearLockout()

      const inputUsername = data.email.trim()
      const serverUsername = resData.user.email || inputUsername
      const rawRole = resolveUserRole(resData.user.roles, resData.user.currentRole)

      const cleanNama = (resData.user.nama || 'Staf Kantin').replace(/\s*\([^)]*\)$/, '')
      const userSekolahId = resData.user.sekolah?.id || defaultSekolahId
      const authenticatedUser: AuthUser = {
        userId: resData.user.id,
        nama: cleanNama,
        email: resData.user.email,
        username: serverUsername,
        sekolahId: userSekolahId,
        sekolahNama: resData.user.sekolah?.nama || 'PAUD SKOOLIA',
        roles: resData.user.roles || [],
        currentRole: rawRole,
      }

      // Simpan token dan data sesi
      auth.setAccessToken(resData.token)
      auth.setUser(authenticatedUser)

      const roleLabel = ROLE_CONFIGS[rawRole]?.label || rawRole

      toast.success(`Selamat datang, ${serverUsername}!`, {
        description: `Peran aktif: ${roleLabel} di ${authenticatedUser.sekolahNama}`,
      })

      // Tentukan rute navigasi tujuan: tiap role langsung diarahkan ke home masing-masing
      // (kasir -> /kasir, pengelola/tu/bendahara/kepsek/admin -> /) untuk meminimalisasi error 403
      const targetPath = getRoleHomePath(rawRole)

      navigate({ to: targetPath, replace: true })
    } catch (err: unknown) {
      const errorObj = err as {
        response?: {
          status?: number
          headers?: unknown
          data?: { message?: string }
        }
        message?: string
      }
      const errorMsg =
        errorObj.response?.data?.message ||
        errorObj.message ||
        'Gagal melakukan proses login staf'

      const nextFailed = failedAttempts + 1
      const isRateLimited = errorObj.response?.status === 429
      const retryAfterSeconds = isRateLimited
        ? parseRetryAfterSeconds(errorObj.response?.headers)
        : null

      if (isRateLimited || nextFailed >= MAX_FAILED_ATTEMPTS) {
        const durationSeconds = retryAfterSeconds ?? DEFAULT_LOCKOUT_SECONDS
        activateLockout(durationSeconds)
        toast.error('Percobaan Login Melebihi Batas', {
          description: `Terlalu banyak percobaan gagal. Akses formulir dibatasi selama ${durationSeconds} detik.`,
        })
      } else {
        setFailedAttempts(nextFailed)
        toast.error('Autentikasi Gagal', { description: errorMsg })
      }
    } finally {
      setIsLoading(false)
    }
  }

  const isLocked = lockoutSeconds > 0

  return (
    <div className='space-y-4'>
      {isLocked && (
        <div
          role='alert'
          className='flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive'
        >
          <ShieldAlert className='size-4 shrink-0' />
          <span>
            Terlalu banyak percobaan gagal. Mohon tunggu{' '}
            <strong>{lockoutSeconds} detik</strong> sebelum mencoba kembali.
          </span>
        </div>
      )}
      <Form {...form}>
        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className={cn('grid gap-4', className)}
          {...props}
        >
          <FormField
            control={form.control}
            name='email'
            render={({ field }) => (
              <FormItem>
                <FormLabel>Username</FormLabel>
                <FormControl>
                  <Input
                    placeholder='Masukkan username'
                    autoComplete='username'
                    disabled={isLoading || isLocked}
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name='password'
            render={({ field }) => (
              <FormItem>
                <FormLabel>Kata Sandi</FormLabel>
                <FormControl>
                  <PasswordInput
                    placeholder='Masukkan kata sandi'
                    autoComplete='current-password'
                    disabled={isLoading || isLocked}
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <Button
            type='submit'
            className='mt-2 w-full h-10 font-semibold'
            disabled={isLoading || isLocked}
          >
            {isLoading ? (
              <Loader2 className='size-4 animate-spin' />
            ) : isLocked ? (
              <span>Tunggu {lockoutSeconds} detik...</span>
            ) : (
              <>
                <LogIn className='size-4' />
                <span>Masuk</span>
              </>
            )}
          </Button>
        </form>
      </Form>
    </div>
  )
}
