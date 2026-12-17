import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { katalogApi } from '@/features/katalog/api/katalog-api'
import { sortCategoriesNewestFirst } from '@/features/katalog/menu-utils'
import type { KategoriItem, MenuItem } from '@/features/katalog/types'
import { getErrorMessage } from '@/lib/validation-error'
import { useIdleDialogStore } from '@/stores/use-idle-dialog-store'
import { kasirApi } from '../api/kasir-api'
import { clearOwnedPendingTapIds } from '../pending-tap-session'
import type { RekapSesiData, SesiKasirData, TransaksiSesiItem } from '../types'

interface UseKasirSessionOptions {
  activeTitikKasirId: number | null
  userId?: string | number | null
  clearCart: () => void
  setCartOwner: (owner: {
    kasirId?: string
    sesiKasirId?: number
    titikKasirId?: number
  }) => void
  fetchPengaturan: (opts?: { silent?: boolean; skipIdleActivity?: boolean }) => Promise<unknown>
  fetchTitikKasir: (force?: boolean) => Promise<unknown>
  isBackgroundSyncPaused: boolean
  onSessionLoaded?: (sesiId: number | null) => Promise<void> | void
}

export function useKasirSession({
  activeTitikKasirId,
  userId,
  clearCart,
  setCartOwner,
  fetchPengaturan,
  fetchTitikKasir,
  isBackgroundSyncPaused,
  onSessionLoaded,
}: UseKasirSessionOptions) {
  const [menus, setMenus] = useState<MenuItem[]>([])
  const [kategoris, setKategoris] = useState<KategoriItem[]>([])
  const [loading, setLoading] = useState(true)
  const [sesi, setSesi] = useState<SesiKasirData | null>(null)
  const [sessionClosedOverride, setSessionClosedOverride] = useState(false)
  const [rekapSesi, setRekapSesi] = useState<RekapSesiData | null>(null)
  const [transactions, setTransactions] = useState<TransaksiSesiItem[]>([])
  const [isHistoryLoading, setIsHistoryLoading] = useState(false)

  const sesiIdRef = useRef<number | null>(null)
  const onSessionLoadedRef = useRef(onSessionLoaded)
  useEffect(() => {
    onSessionLoadedRef.current = onSessionLoaded
  })

  const isSessionClosed = sesi?.status === 'DITUTUP' || sessionClosedOverride

  const loadSesiData = useCallback(async () => {
    try {
      setIsHistoryLoading(true)
      let currentSesi = await kasirApi.getSesiAktif(
        activeTitikKasirId ?? undefined
      )
      if (!currentSesi) {
        try {
          currentSesi = await kasirApi.bukaSesi(
            activeTitikKasirId ?? undefined
          )
        } catch (openErr: unknown) {
          const openMsg = getErrorMessage(openErr, '').toLowerCase()
          if (openMsg.includes('sudah ditutup')) {
            setSessionClosedOverride(true)
            setSesi((prev) =>
              prev ? { ...prev, status: 'DITUTUP' } : prev
            )
            return null
          }
          throw openErr
        }
      }

      setSesi(currentSesi)
      sesiIdRef.current = currentSesi?.id ?? null
      setSessionClosedOverride(currentSesi?.status === 'DITUTUP')

      if (currentSesi?.id) {
        setCartOwner({
          kasirId: userId != null ? String(userId) : undefined,
          sesiKasirId: currentSesi.id,
          titikKasirId: activeTitikKasirId ?? undefined,
        })
        const [rekap, trxList] = await Promise.all([
          kasirApi.getRekapSesi(currentSesi.id),
          kasirApi.getRiwayatTransaksiSesi(currentSesi.id),
        ])
        setRekapSesi(rekap)
        setTransactions(trxList)
      }
      return currentSesi
    } catch {
      return null
    } finally {
      setIsHistoryLoading(false)
    }
  }, [activeTitikKasirId, userId, setCartOwner])

  const handleSessionClosed = useCallback(
    (closedSesi?: SesiKasirData) => {
      clearCart()
      clearOwnedPendingTapIds()
      setSessionClosedOverride(true)
      if (closedSesi) {
        setSesi((prev) => ({
          ...prev,
          ...closedSesi,
          status: 'DITUTUP',
        }))
      } else {
        setSesi((prev) => (prev ? { ...prev, status: 'DITUTUP' } : prev))
      }
      void loadSesiData()
    },
    [clearCart, loadSesiData]
  )

  const loadKatalogData = useCallback(async () => {
    try {
      setLoading(true)
      const [menuData, kategoriData] = await Promise.all([
        katalogApi.getMenuList(undefined, true),
        katalogApi.getKategoriList(true),
        fetchPengaturan(),
        fetchTitikKasir(true),
      ])
      setMenus(menuData)
      setKategoris(sortCategoriesNewestFirst(kategoriData))
    } catch {
      toast.error('Gagal memuat katalog menu atau pengaturan POS')
    } finally {
      setLoading(false)
    }
  }, [fetchPengaturan, fetchTitikKasir])

  useEffect(() => {
    let isMounted = true
    const init = async () => {
      try {
        const [menuData, kategoriData] = await Promise.all([
          katalogApi.getMenuList(undefined, true),
          katalogApi.getKategoriList(true),
          fetchPengaturan(),
          fetchTitikKasir(true),
        ])
        if (isMounted) {
          setMenus(menuData)
          setKategoris(sortCategoriesNewestFirst(kategoriData))
          setLoading(false)
        }
        const loadedSesi = await loadSesiData()
        await onSessionLoadedRef.current?.(loadedSesi?.id ?? null)
      } catch {
        if (isMounted) {
          toast.error('Gagal memuat katalog menu atau pengaturan POS')
          setLoading(false)
        }
      }
    }

    void init()
    return () => {
      isMounted = false
    }
  }, [fetchPengaturan, fetchTitikKasir, loadSesiData])

  useEffect(() => {
    const timer = setInterval(async () => {
      if (useIdleDialogStore.getState().open || isBackgroundSyncPaused) {
        return
      }

      try {
        const [latestMenus] = await Promise.all([
          katalogApi.getMenuList(undefined, true, {
            silent: true,
            skipIdleActivity: true,
          }),
          fetchPengaturan({ silent: true, skipIdleActivity: true }),
        ])
        setMenus(latestMenus)
      } catch {
        // Abaikan kegagalan background polling agar tidak mengganggu antarmuka kasir
      }
    }, 10000)

    return () => clearInterval(timer)
  }, [isBackgroundSyncPaused, fetchPengaturan])

  return {
    menus,
    kategoris,
    loading,
    sesi,
    sesiIdRef,
    isSessionClosed,
    rekapSesi,
    transactions,
    isHistoryLoading,
    loadSesiData,
    handleSessionClosed,
    loadKatalogData,
  }
}
