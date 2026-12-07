import { useCallback, useEffect, useRef } from 'react'
import { toast } from 'sonner'
import {
  API_ACTIVITY_EVENT,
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
/** ID tunggal toast peringatan idle agar tidak menumpuk di layar. */
const IDLE_WARNING_TOAST_ID = 'idle-session-warning'
/** Lama tampil maksimum toast peringatan idle sebelum ditutup paksa (ms). */
const IDLE_WARNING_TOAST_DURATION_MS = 15_000

/** Event window yang langsung dihitung sebagai aktivitas pengguna. */
const EVENT_AKTIVITAS: Array<keyof WindowEventMap> = [
  'pointerdown',
  'keydown',
  'touchstart',
  'wheel',
]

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
  const adaToastPeringatan = useRef(false)
  const timerAutoClosePeringatan = useRef<number | null>(null)
  const peringatanTutupPadaMs = useRef<number | null>(null)
  const posisiPointerTerakhir = useRef<PointerPosition | null>(null)

  const hapusTimerAutoClosePeringatan = useCallback(() => {
    if (timerAutoClosePeringatan.current !== null) {
      window.clearTimeout(timerAutoClosePeringatan.current)
      timerAutoClosePeringatan.current = null
    }
    peringatanTutupPadaMs.current = null
  }, [])

  const tutupToastPeringatan = useCallback(() => {
    hapusTimerAutoClosePeringatan()
    if (!adaToastPeringatan.current) return
    adaToastPeringatan.current = false
    toast.dismiss(IDLE_WARNING_TOAST_ID)
  }, [hapusTimerAutoClosePeringatan])

  const catatAktivitas = useCallback(
    (kirimHeartbeat = true) => {
      if (useIdleDialogStore.getState().open) return
      const sekarang = Date.now()
      aktivitasTerakhir.current = sekarang
      sudahPeringatan.current = false
      sudahExpired.current = false
      tutupToastPeringatan()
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
    },
    [tutupToastPeringatan]
  )

  useEffect(() => {
    const awal = Date.now()
    aktivitasTerakhir.current = awal
    sharedWriteTerakhir.current = awal
    writeSharedIdleActivityAt(awal)
    sudahPeringatan.current = false
    sudahExpired.current = false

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
      if (
        adaToastPeringatan.current &&
        peringatanTutupPadaMs.current !== null &&
        Date.now() >= peringatanTutupPadaMs.current
      ) {
        tutupToastPeringatan()
      }
      if (useIdleDialogStore.getState().open) return
      if (typeof useAuthStore.getState !== 'function') return
      // Hanya verifikasi validitas sesi ke server (401 -> reset/dialog) tanpa memperpanjang TTL idle di backend.
      void useAuthStore.getState().auth.verifySession({ skipIdleActivity: true })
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
        tutupToastPeringatan()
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
      if (
        adaToastPeringatan.current &&
        peringatanTutupPadaMs.current !== null &&
        now >= peringatanTutupPadaMs.current
      ) {
        tutupToastPeringatan()
      }
      const batasMs = Math.max(1, auth.idleTimeoutSeconds) * 1000
      const sisaMs = aktivitasTerakhir.current + batasMs - now
      const status = statusIdle(aktivitasTerakhir.current, now, batasMs)

      if (status === 'warning' && !sudahPeringatan.current) {
        sudahPeringatan.current = true
        const sisaDetik = Math.max(1, Math.round(sisaMs / 1000))
        const durasiAutoCloseMs = Math.min(
          IDLE_WARNING_TOAST_DURATION_MS,
          Math.max(1_000, sisaMs)
        )
        hapusTimerAutoClosePeringatan()
        adaToastPeringatan.current = true
        peringatanTutupPadaMs.current = now + durasiAutoCloseMs

        const tandaiToastTertutup = () => {
          adaToastPeringatan.current = false
          hapusTimerAutoClosePeringatan()
        }

        toast.warning(
          `Sesi akan berakhir dalam ${sisaDetik} detik. Gerakkan mouse atau tekan tombol untuk tetap masuk.`,
          {
            id: IDLE_WARNING_TOAST_ID,
            duration: durasiAutoCloseMs,
            onDismiss: tandaiToastTertutup,
            onAutoClose: tandaiToastTertutup,
          }
        )
        // Fallback paksa: timer internal Sonner bisa ter-pause saat hover/tab hidden/overlay modal.
        timerAutoClosePeringatan.current = window.setTimeout(() => {
          tutupToastPeringatan()
        }, durasiAutoCloseMs)
      }

      if (status === 'expired') {
        sudahExpired.current = true
        tutupToastPeringatan()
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
      tutupToastPeringatan()
    }
  }, [catatAktivitas, hapusTimerAutoClosePeringatan, tutupToastPeringatan])
}
