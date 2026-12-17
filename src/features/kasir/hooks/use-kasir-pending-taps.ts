import { useCallback, useRef, useState } from 'react'
import { toast } from 'sonner'
import { useAuthStore } from '@/stores/auth-store'
import type { CartItem } from '@/stores/use-cart-store'
import { kasirApi, type TapTransaksiData } from '../api/kasir-api'
import { sanitizeKasirErrorMessage } from '../kasir-error'
import {
  addOwnedPendingTapId,
  getOwnedPendingTapIds,
  removeOwnedPendingTapId,
  shouldAutoOpenPendingTap,
} from '../pending-tap-session'
import type { ReceiptLineItem } from '../types'

interface UseKasirPendingTapsOptions {
  sesiIdRef: React.MutableRefObject<number | null>
  items: CartItem[]
  onConfirmSuccess: (confirmed: TapTransaksiData, snapshotItems: ReceiptLineItem[]) => void
  onErrorAudio: () => void
}

export function useKasirPendingTaps({
  sesiIdRef,
  items,
  onConfirmSuccess,
  onErrorAudio,
}: UseKasirPendingTapsOptions) {
  const [pendingTaps, setPendingTaps] = useState<TapTransaksiData[]>([])
  const [pendingTapDialogOpen, setPendingTapDialogOpen] = useState(false)
  const [isPendingActionProcessing, setIsPendingActionProcessing] = useState(false)
  const [pendingTapError, setPendingTapError] = useState<string | null>(null)
  const [pendingCartSnapshots, setPendingCartSnapshots] = useState<
    Record<number, ReceiptLineItem[]>
  >({})
  const pendingActionLockRef = useRef(false)
  const hasAutoOpenedPendingRef = useRef(false)

  const loadPendingTaps = useCallback(
    async (autoOpenIfPresent = false, sesiIdOverride?: number | null) => {
      try {
        const list = await kasirApi.getTapMenunggu()
        setPendingTaps(list)
        if (!autoOpenIfPresent || hasAutoOpenedPendingRef.current) return

        const currentSesiId =
          sesiIdOverride !== undefined ? sesiIdOverride : sesiIdRef.current
        const currentUserId = useAuthStore.getState().auth.user?.userId ?? null
        const ownedPendingIds = getOwnedPendingTapIds(currentUserId, currentSesiId)

        const adaMilikSesiIni = list.some((tap) =>
          shouldAutoOpenPendingTap(tap, {
            ownedPendingIds,
            currentSesiId,
            currentUserId,
          })
        )

        if (adaMilikSesiIni) {
          hasAutoOpenedPendingRef.current = true
          setPendingTapError(null)
          setPendingTapDialogOpen(true)
        }
      } catch {
        // Abaikan bila endpoint belum siap / offline
      }
    },
    [sesiIdRef]
  )

  const registerPendingTap = useCallback(
    (
      result: TapTransaksiData,
      snapshotItems: ReceiptLineItem[],
      userId?: string | number | null,
      sesiId?: number | null
    ) => {
      if (!result.pendingId) return
      const pId = result.pendingId
      addOwnedPendingTapId(pId, userId, sesiId)
      setPendingCartSnapshots((prev) => ({ ...prev, [pId]: snapshotItems }))
      setPendingTaps((prev) => {
        const filtered = prev.filter((item) => item.pendingId !== pId)
        return [result, ...filtered]
      })
      setPendingTapError(null)
      setPendingTapDialogOpen(true)
    },
    []
  )

  const clearPendingItemState = useCallback((pendingId: number, closeIfEmpty = false) => {
    removeOwnedPendingTapId(pendingId)
    setPendingTaps((prev) => {
      const remaining = prev.filter((item) => item.pendingId !== pendingId)
      if (closeIfEmpty && remaining.length === 0) {
        setPendingTapDialogOpen(false)
      }
      return remaining
    })
    setPendingCartSnapshots((prev) => {
      const next = { ...prev }
      delete next[pendingId]
      return next
    })
  }, [])

  const handleConfirmPendingTap = useCallback(
    async (pendingId: number) => {
      if (pendingActionLockRef.current || isPendingActionProcessing) return
      pendingActionLockRef.current = true
      setIsPendingActionProcessing(true)
      setPendingTapError(null)

      try {
        const confirmed = await kasirApi.konfirmasiTap(pendingId)
        const snapshotItems =
          pendingCartSnapshots[pendingId] ??
          items.map((it) => ({
            menuId: it.menu.id,
            namaMenu: it.menu.nama,
            qty: it.qty,
            hargaSatuan: it.menu.hargaJual,
            subtotal: it.subtotal,
          }))

        clearPendingItemState(pendingId)
        setPendingTapDialogOpen(false)
        onConfirmSuccess(confirmed, snapshotItems)
        toast.success('Transaksi berhasil dikonfirmasi')
      } catch (err: unknown) {
        onErrorAudio()
        const axiosErr = err as {
          response?: { status?: number; data?: { message?: string } }
        }
        const status = axiosErr.response?.status
        const rawMsg =
          axiosErr.response?.data?.message ||
          (err instanceof Error ? err.message : '') ||
          'Gagal mengonfirmasi transaksi'
        const lowerMsg = rawMsg.toLowerCase()
        const isStaleOrCancelled =
          status === 404 ||
          lowerMsg.includes('tidak ditemukan') ||
          lowerMsg.includes('sudah dibatalkan') ||
          lowerMsg.includes('kedaluwarsa')

        const friendlyMsg = isStaleOrCancelled
          ? 'Permintaan konfirmasi sudah dibatalkan, kedaluwarsa, atau tidak ditemukan.'
          : sanitizeKasirErrorMessage(rawMsg, 'Gagal mengonfirmasi transaksi')

        if (isStaleOrCancelled) {
          clearPendingItemState(pendingId)
          setPendingTapDialogOpen(false)
          toast.error(friendlyMsg)
          void loadPendingTaps(false)
        } else {
          setPendingTapError(friendlyMsg)
          toast.error(friendlyMsg)
        }
      } finally {
        pendingActionLockRef.current = false
        setIsPendingActionProcessing(false)
      }
    },
    [
      isPendingActionProcessing,
      pendingCartSnapshots,
      items,
      clearPendingItemState,
      onConfirmSuccess,
      onErrorAudio,
      loadPendingTaps,
    ]
  )

  const handleCancelPendingTap = useCallback(
    async (pendingId: number) => {
      if (pendingActionLockRef.current || isPendingActionProcessing) return
      pendingActionLockRef.current = true
      setIsPendingActionProcessing(true)
      setPendingTapError(null)

      try {
        await kasirApi.batalTap(pendingId)
        clearPendingItemState(pendingId, true)
        toast.info('Permintaan konfirmasi dibatalkan. Saldo siswa tetap utuh.')
      } catch (err: unknown) {
        onErrorAudio()
        const axiosErr = err as {
          response?: { status?: number; data?: { message?: string } }
        }
        const status = axiosErr.response?.status
        const rawMsg =
          axiosErr.response?.data?.message ||
          (err instanceof Error ? err.message : '') ||
          'Gagal membatalkan permintaan konfirmasi'
        const lowerMsg = rawMsg.toLowerCase()
        const isStale =
          status === 404 ||
          status === 409 ||
          lowerMsg.includes('tidak ditemukan') ||
          lowerMsg.includes('sudah dikonfirmasi') ||
          lowerMsg.includes('sudah dibatalkan')

        const friendlyMsg = isStale
          ? 'Permintaan konfirmasi sudah diproses, dibatalkan, atau kedaluwarsa.'
          : sanitizeKasirErrorMessage(
              rawMsg,
              'Gagal membatalkan permintaan konfirmasi'
            )

        if (isStale) {
          clearPendingItemState(pendingId)
          setPendingTapDialogOpen(false)
          toast.error(friendlyMsg)
          void loadPendingTaps(false)
        } else {
          setPendingTapError(friendlyMsg)
          toast.error(friendlyMsg)
        }
      } finally {
        pendingActionLockRef.current = false
        setIsPendingActionProcessing(false)
      }
    },
    [isPendingActionProcessing, clearPendingItemState, onErrorAudio, loadPendingTaps]
  )

  return {
    pendingTaps,
    pendingTapDialogOpen,
    setPendingTapDialogOpen,
    isPendingActionProcessing,
    pendingTapError,
    setPendingTapError,
    loadPendingTaps,
    registerPendingTap,
    handleConfirmPendingTap,
    handleCancelPendingTap,
  }
}
