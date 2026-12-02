import { useCallback, useEffect, useRef } from 'react'
import { toast } from 'sonner'
import {
  API_ACTIVITY_EVENT,
  DEFAULT_IDLE_TIMEOUT_SECONDS,
  IDLE_LAST_ACTIVITY_STORAGE_KEY,
  readSharedIdleActivityAt,
  shouldCountPointerMove,
  statusIdle,
  writeSharedIdleActivityAt,
  type PointerPosition,
} from '@/lib/idle-timeout'
import { useAuthStore } from '@/stores/auth-store'
import {
  captureSessionHolder,
  useIdleDialogStore,
} from '@/stores/use-idle-dialog-store'

/** Jarak minimum dua heartbeat aktivitas ke server. */
const HEARTBEAT_THROTTLE_MS = 30_000
/** Jarak minimum penulisan aktivitas bersama ke localStorage antar tab. */
const SHARED_ACTIVITY_SYNC_THROTTLE_MS = 1_000
/** Tiap berapa ms status idle dihitung (1 detik untuk presisi batas). */
const CEK_INTERVAL_MS = 1_000

/** Event window yang langsung dihitung sebagai aktivitas pengguna. */
const EVENT_AKTIVITAS: Array<keyof WindowEventMap> = [
  'pointerdown',
  'keydown',
  'touchstart',
  'wheel',
]

/**
 * Hitung dan simpan sisa detik sesi idle ke `useIdleDialogStore`.
 *
 * @param aktivitasMs cap waktu aktivitas terakhir (epoch ms)
 * @param nowMs cap waktu sekarang (epoch ms)
 */
function syncIdleCountdown(aktivitasMs: number, nowMs: number): void {
  const idleDetik =
    typeof useAuthStore.getState === 'function'
      ? Math.max(1, useAuthStore.getState().auth.idleTimeoutSeconds)
      : DEFAULT_IDLE_TIMEOUT_SECONDS
  const batasMs = idleDetik * 1000
  const sisaDetik = Math.max(0, Math.ceil((aktivitasMs + batasMs - nowMs) / 1000))
  useIdleDialogStore.getState().setRemainingSeconds(sisaDetik)
}

/**
 * Auto-logout idle untuk semua peran.
 *
 * Timer mulai ketika layout terautentikasi dipasang, yaitu setelah pengguna
 * berhasil masuk. Sebelum login tidak ada sesi yang dihitung sebagai idle.
 *
 * Aktivitas pengguna (klik, ketik, gerak cursor >= 10px, sentuh, scroll/wheel,
 * dan request API nyata dari interaksi pengguna) memperbarui `lastActivityAt`
 * dan mengirim heartbeat ke `/api/auth/me` maksimal 1x per 30 detik.
 * Perubahan visibilitas tab (`visibilitychange`) hanya memverifikasi sesi ke server
 * tanpa mereset countdown idle.
 */
export function useIdleTimeout() {
  const aktivitasTerakhir = useRef(0)
  const heartbeatTerakhir = useRef(0)
  const sharedWriteTerakhir = useRef(0)
  const sudahPeringatan = useRef(false)
  const sudahExpired = useRef(false)
  const posisiPointerTerakhir = useRef<PointerPosition | null>(null)

  const catatAktivitas = useCallback((kirimHeartbeat = true) => {
    if (useIdleDialogStore.getState().open) return
    const sekarang = Date.now()
    aktivitasTerakhir.current = sekarang
    sudahPeringatan.current = false
    sudahExpired.current = false
    syncIdleCountdown(sekarang, sekarang)
    if (sekarang - sharedWriteTerakhir.current >= SHARED_ACTIVITY_SYNC_THROTTLE_MS) {
      sharedWriteTerakhir.current = sekarang
      writeSharedIdleActivityAt(sekarang)
    }
    if (!kirimHeartbeat) return
    if (sekarang - heartbeatTerakhir.current < HEARTBEAT_THROTTLE_MS) return
    heartbeatTerakhir.current = sekarang
    if (typeof useAuthStore.getState !== 'function') return
    // verifySession memanggil GET /api/auth/me secara silent untuk menyegar TTL idle di BE.
    void useAuthStore.getState().auth.verifySession()
  }, [])

  useEffect(() => {
    const awal = Date.now()
    aktivitasTerakhir.current = awal
    sharedWriteTerakhir.current = awal
    writeSharedIdleActivityAt(awal)
    sudahPeringatan.current = false
    sudahExpired.current = false
    syncIdleCountdown(awal, awal)

    const handleEventBiasa = () => {
      catatAktivitas(true)
    }

    const handlePointerMove = (e: PointerEvent) => {
      const posisiBaru = { x: e.clientX, y: e.clientY }
      if (!shouldCountPointerMove(posisiPointerTerakhir.current, posisiBaru)) {
        return
      }
      posisiPointerTerakhir.current = posisiBaru
      catatAktivitas(true)
    }

    const handleApiActivity = () => {
      // Request API non-heartbeat sudah menyegar TTL di server; cukup segarkan timer lokal.
      catatAktivitas(false)
    }

    EVENT_AKTIVITAS.forEach((nama) => {
      window.addEventListener(nama, handleEventBiasa, { passive: true })
    })
    window.addEventListener('pointermove', handlePointerMove, { passive: true })
    // Tangkap event scroll pada kontainer internal (mis. review ekspor / modal) via capture phase.
    window.addEventListener('scroll', handleEventBiasa, {
      capture: true,
      passive: true,
    })
    window.addEventListener(API_ACTIVITY_EVENT, handleApiActivity)

    const saatTerlihat = () => {
      if (document.visibilityState !== 'visible') return
      if (useIdleDialogStore.getState().open) return
      if (typeof useAuthStore.getState !== 'function') return
      // Hanya verifikasi validitas sesi ke server (401 -> reset/dialog); respons 200 tidak boleh mereset countdown.
      void useAuthStore.getState().auth.verifySession()
    }
    document.addEventListener('visibilitychange', saatTerlihat)

    const sinkronkanDariShared = (candidateMs: number | null, nowMs: number) => {
      if (
        candidateMs &&
        candidateMs > aktivitasTerakhir.current &&
        candidateMs <= nowMs + 5_000
      ) {
        aktivitasTerakhir.current = Math.min(candidateMs, nowMs)
        sudahPeringatan.current = false
        sudahExpired.current = false
        syncIdleCountdown(aktivitasTerakhir.current, nowMs)
      }
    }

    const handleStorageActivity = (e: StorageEvent) => {
      if (e.key !== IDLE_LAST_ACTIVITY_STORAGE_KEY || !e.newValue) return
      if (useIdleDialogStore.getState().open) return
      const sharedAt = Number(e.newValue)
      if (!Number.isFinite(sharedAt)) return
      sinkronkanDariShared(sharedAt, Date.now())
    }
    window.addEventListener('storage', handleStorageActivity)

    const timer = window.setInterval(() => {
      if (sudahExpired.current) return
      if (typeof useAuthStore.getState !== 'function') return
      const { auth } = useAuthStore.getState()
      if (!auth.isAuthenticated()) return
      const now = Date.now()
      sinkronkanDariShared(readSharedIdleActivityAt(), now)
      syncIdleCountdown(aktivitasTerakhir.current, now)
      const batasMs = Math.max(1, auth.idleTimeoutSeconds) * 1000
      const status = statusIdle(aktivitasTerakhir.current, now, batasMs)

      if (status === 'warning' && !sudahPeringatan.current) {
        sudahPeringatan.current = true
        const sisaDetik = Math.max(
          1,
          Math.round((aktivitasTerakhir.current + batasMs - now) / 1000)
        )
        toast.warning(
          `Sesi akan berakhir dalam ${sisaDetik} detik. Gerakkan mouse atau tekan tombol untuk tetap masuk.`,
          { duration: 15_000 }
        )
      }

      if (status === 'expired') {
        sudahExpired.current = true
        useIdleDialogStore.getState().setRemainingSeconds(0)
        if (!useIdleDialogStore.getState().open) {
          const { holderName, roleLabel } = captureSessionHolder({
            name: auth.user?.nama || auth.user?.username,
            role: auth.user?.currentRole,
          })
          useIdleDialogStore.getState().openDialog(holderName, roleLabel)
        }
        auth.reset()
      }
    }, CEK_INTERVAL_MS)

    return () => {
      EVENT_AKTIVITAS.forEach((nama) => {
        window.removeEventListener(nama, handleEventBiasa)
      })
      window.removeEventListener('pointermove', handlePointerMove)
      window.removeEventListener('scroll', handleEventBiasa, { capture: true })
      window.removeEventListener(API_ACTIVITY_EVENT, handleApiActivity)
      document.removeEventListener('visibilitychange', saatTerlihat)
      window.removeEventListener('storage', handleStorageActivity)
      window.clearInterval(timer)
      useIdleDialogStore.getState().setRemainingSeconds(null)
    }
  }, [catatAktivitas])
}
