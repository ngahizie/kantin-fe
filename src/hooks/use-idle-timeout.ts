import { useCallback, useEffect, useRef } from 'react'
import { toast } from 'sonner'
import { statusIdle } from '@/lib/idle-timeout'
import { useAuthStore } from '@/stores/auth-store'

/** Jarak minimum dua heartbeat aktivitas ke server. */
const HEARTBEAT_THROTTLE_MS = 30_000
/** Tiap berapa ms status idle dihitung. */
const CEK_INTERVAL_MS = 5_000
/** Event yang dianggap aktivitas pengguna. */
const EVENT_AKTIVITAS: Array<keyof WindowEventMap> = [
  'pointerdown',
  'keydown',
  'touchstart',
  'wheel',
]

/**
 * Auto-logout idle untuk semua peran.
 *
 * <p>Server Redis adalah sumber kebenaran: filter backend menolak request saat
 * kunci idle habis. Hook ini hanya mencatat aktivitas lokal, mengirim heartbeat
 * lewat `/api/auth/me`, dan menampilkan peringatan. Timer browser bisa di-throttle
 * pada tab tersembunyi, jadi hook tidak pernah dijadikan satu-satunya pengatur.
 */
export function useIdleTimeout() {
  const aktivitasTerakhir = useRef(0)
  const heartbeatTerakhir = useRef(0)
  const sudahPeringatan = useRef(false)

  const catatAktivitas = useCallback(() => {
    aktivitasTerakhir.current = Date.now()
    sudahPeringatan.current = false
    const sekarang = Date.now()
    if (sekarang - heartbeatTerakhir.current < HEARTBEAT_THROTTLE_MS) return
    heartbeatTerakhir.current = sekarang
    // verifySession memanggil GET /api/auth/me secara silent. Request itu
    // menyegar TTL idle di backend.
    void useAuthStore.getState().auth.verifySession()
  }, [])

  useEffect(() => {
    aktivitasTerakhir.current = Date.now()
    EVENT_AKTIVITAS.forEach((nama) => {
      window.addEventListener(nama, catatAktivitas, { passive: true })
    })

    const saatTerlihat = () => {
      if (document.visibilityState !== 'visible') return
      // Tab lain mungkin masih aktif. Tanyakan server sebelum memutuskan logout.
      void useAuthStore
        .getState()
        .auth.verifySession()
        .then((masihAktif) => {
          if (masihAktif) {
            aktivitasTerakhir.current = Date.now()
            sudahPeringatan.current = false
          }
        })
    }
    document.addEventListener('visibilitychange', saatTerlihat)

    const timer = window.setInterval(() => {
      const { auth } = useAuthStore.getState()
      if (!auth.isAuthenticated()) return
      const batasMs = Math.max(1, auth.idleTimeoutSeconds) * 1000
      const status = statusIdle(aktivitasTerakhir.current, Date.now(), batasMs)

      if (status === 'warning' && !sudahPeringatan.current) {
        sudahPeringatan.current = true
        const sisaDetik = Math.max(
          1,
          Math.round((aktivitasTerakhir.current + batasMs - Date.now()) / 1000),
        )
        toast.warning(
          `Sesi akan berakhir dalam ${sisaDetik} detik. Gerakkan mouse atau tekan tombol untuk tetap masuk.`,
          { duration: 15_000 },
        )
      }

      if (status === 'expired') {
        auth.reset()
        toast.info('Sesi berakhir karena tidak ada aktivitas. Silakan masuk kembali.')
        window.location.assign('/sign-in')
      }
    }, CEK_INTERVAL_MS)

    return () => {
      EVENT_AKTIVITAS.forEach((nama) => {
        window.removeEventListener(nama, catatAktivitas)
      })
      document.removeEventListener('visibilitychange', saatTerlihat)
      window.clearInterval(timer)
    }
  }, [catatAktivitas])
}
