import { useState, useEffect, useMemo, useRef, useCallback } from 'react'
import { Plus, Barcode } from 'lucide-react'
import { Header } from '@/components/layout/header'
import { HeaderActions, HeaderBreadcrumb } from '@/components/layout/header-actions'
import { Main } from '@/components/layout/main'
import { Button } from '@/components/ui/button'
import { toast } from 'sonner'
import { useIdleDialogStore } from '@/stores/use-idle-dialog-store'
import { useNavigate, useSearch } from '@tanstack/react-router'
import {
  getLatestKatalogChangeId,
  subscribeKatalogChanges,
} from '@/lib/katalog-sync'
import { beepAudioEngine } from '@/hooks/use-beep-audio'
import { MutasiStokBatchModal } from '@/features/stok/components/mutasi-stok-batch-modal'
import { katalogApi } from './api/katalog-api'
import { MenuDeleteDialog } from './components/menu-delete-dialog'
import { MenuSummaryCards } from './components/menu-summary-cards'
import { MenuTableCard } from './components/menu-table-card'
import { MenuFormModal } from './menu-form-modal'
import {
  findMenuByBarcodeExact,
  matchesMenuSearchQuery,
  shouldPauseMenuAutoRefresh,
  sortMenusNewestFirst,
} from './menu-utils'
import type { MenuItem, KategoriItem } from './types'

const PAGE_SIZE = 10

async function fetchKatalogData(background = false) {
  const reqOpts = background
    ? { silent: true, skipIdleActivity: true }
    : undefined
  const [menus, categories] = await Promise.all([
    katalogApi.getMenuList(undefined, false, reqOpts),
    katalogApi.getKategoriList(false, reqOpts),
  ])
  return {
    menus: sortMenusNewestFirst(menus),
    categories,
  }
}

export function MenuPage() {
  const [menuList, setMenuList] = useState<MenuItem[]>([])
  const [kategoriList, setKategoriList] = useState<KategoriItem[]>([])
  const [loading, setLoading] = useState(true)

  // Filter & Search states
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedKategoriId, setSelectedKategoriId] = useState<string>('all')
  const [selectedStatus, setSelectedStatus] = useState<string>('all')
  const [currentPage, setCurrentPage] = useState(1)

  // Modal form state
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [isBatchModalOpen, setIsBatchModalOpen] = useState(false)
  const [selectedMenu, setSelectedMenu] = useState<MenuItem | null>(null)
  const [initialAksiStok, setInitialAksiStok] = useState<'NONE' | 'MASUK' | 'OPNAME' | 'RUSAK'>('NONE')

  const searchParams = useSearch({ strict: false }) as {
    editMenuId?: string | number
    aksi?: 'NONE' | 'MASUK' | 'OPNAME' | 'RUSAK'
  }
  const navigate = useNavigate()
  const autoEditHandledRef = useRef<string | number | null>(null)

  // Delete & status toggle states
  const [deleteTarget, setDeleteTarget] = useState<MenuItem | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [activeDeleteTarget, setActiveDeleteTarget] = useState<MenuItem | null>(null)
  const [togglingId, setTogglingId] = useState<number | null>(null)

  const [isDocumentHidden, setIsDocumentHidden] = useState(() =>
    typeof document !== 'undefined' ? document.visibilityState === 'hidden' : false
  )

  const isAutoRefreshPaused = shouldPauseMenuAutoRefresh({
    isModalOpen: isModalOpen || isBatchModalOpen,
    hasDeleteTarget: Boolean(deleteTarget),
    isDeleting,
    togglingId,
    isDocumentHidden,
  })

  const isMountedRef = useRef(true)
  const inFlightCountRef = useRef(0)
  const activeSyncIdRef = useRef(0)
  const mutationEpochRef = useRef(0)
  const pendingSyncRef = useRef(false)
  const lastSeenChangeIdRef = useRef<string | null>(null)
  const isAutoRefreshPausedRef = useRef(isAutoRefreshPaused)
  const ignoringLocalToggleRef = useRef(false)

  const handleDeleteClick = (item: MenuItem) => {
    setDeleteTarget(item)
    setActiveDeleteTarget(item)
  }

  const commitKatalogData = useCallback(
    (menus: MenuItem[], categories: KategoriItem[]) => {
      setMenuList(menus)
      setKategoriList(categories)
    },
    []
  )

  const syncKatalogRef = useRef<(force?: boolean) => Promise<void>>(
    async () => {}
  )

  // Sinkronisasi latar belakang event-driven tanpa mengganggu state tabel/form
  const syncKatalog = useCallback(
    async (force = false) => {
      const hiddenNow =
        typeof document !== 'undefined' && document.visibilityState === 'hidden'
      if (
        !force &&
        (useIdleDialogStore.getState().open ||
          isAutoRefreshPausedRef.current ||
          hiddenNow ||
          inFlightCountRef.current > 0)
      ) {
        return
      }

      pendingSyncRef.current = false
      inFlightCountRef.current += 1
      const syncId = ++activeSyncIdRef.current
      const requestEpoch = mutationEpochRef.current
      const syncChangeId = getLatestKatalogChangeId()
      let succeeded = false

      try {
        const { menus, categories } = await fetchKatalogData(!force)
        if (!isMountedRef.current || syncId !== activeSyncIdRef.current) return
        if (!force && requestEpoch !== mutationEpochRef.current) return

        commitKatalogData(menus, categories)
        lastSeenChangeIdRef.current = syncChangeId
        succeeded = true
      } catch {
        // Abaikan kegagalan sinkronisasi latar belakang agar tidak mengganggu antarmuka
      } finally {
        inFlightCountRef.current = Math.max(0, inFlightCountRef.current - 1)
        const latestId = getLatestKatalogChangeId()
        if (latestId && latestId !== syncChangeId) {
          pendingSyncRef.current = true
        }
        const stillHidden =
          typeof document !== 'undefined' && document.visibilityState === 'hidden'
        if (
          succeeded &&
          isMountedRef.current &&
          inFlightCountRef.current === 0 &&
          pendingSyncRef.current &&
          !isAutoRefreshPausedRef.current &&
          !stillHidden
        ) {
          void syncKatalogRef.current()
        }
      }
    },
    [commitKatalogData]
  )

  useEffect(() => {
    syncKatalogRef.current = syncKatalog
  }, [syncKatalog])

  useEffect(() => {
    isAutoRefreshPausedRef.current = isAutoRefreshPaused
    if (!isAutoRefreshPaused && pendingSyncRef.current) {
      void syncKatalog()
    }
  }, [isAutoRefreshPaused, syncKatalog])

  useEffect(() => {
    isMountedRef.current = true
    const init = async () => {
      pendingSyncRef.current = false
      inFlightCountRef.current += 1
      const syncId = ++activeSyncIdRef.current
      const syncChangeId = getLatestKatalogChangeId()
      let succeeded = false
      try {
        const { menus, categories } = await fetchKatalogData()
        if (isMountedRef.current && syncId === activeSyncIdRef.current) {
          commitKatalogData(menus, categories)
          lastSeenChangeIdRef.current = syncChangeId
          succeeded = true
        }
      } catch (err: unknown) {
        if (isMountedRef.current && syncId === activeSyncIdRef.current) {
          const error = err as { message?: string }
          toast.error(error.message || 'Gagal memuat data katalog menu')
        }
      } finally {
        inFlightCountRef.current = Math.max(0, inFlightCountRef.current - 1)
        const latestId = getLatestKatalogChangeId()
        if (latestId && latestId !== syncChangeId) {
          pendingSyncRef.current = true
        }
        if (isMountedRef.current && inFlightCountRef.current === 0) {
          setLoading(false)
          const stillHidden =
            typeof document !== 'undefined' && document.visibilityState === 'hidden'
          if (
            succeeded &&
            pendingSyncRef.current &&
            !isAutoRefreshPausedRef.current &&
            !stillHidden
          ) {
            void syncKatalog()
          }
        }
      }
    }
    void init()
    return () => {
      isMountedRef.current = false
    }
  }, [commitKatalogData, syncKatalog])

  // Auto-refresh event-driven: hanya menyinkronkan ulang bila ada perubahan
  // (mutasi lokal di app / BroadcastChannel antar tab / perubahan tertunda saat kembali fokus)
  useEffect(() => {
    const checkAndSyncIfChanged = () => {
      const hidden =
        typeof document !== 'undefined' && document.visibilityState === 'hidden'
      setIsDocumentHidden(hidden)
      if (hidden) return

      const latestId = getLatestKatalogChangeId()
      if (latestId && latestId !== lastSeenChangeIdRef.current) {
        pendingSyncRef.current = true
      }

      if (!isAutoRefreshPausedRef.current && pendingSyncRef.current) {
        void syncKatalog()
      }
    }

    const unsubscribe = subscribeKatalogChanges((event) => {
      if (!event.isCrossTab && ignoringLocalToggleRef.current) {
        lastSeenChangeIdRef.current = event.id
        return
      }

      pendingSyncRef.current = true
      const hidden =
        typeof document !== 'undefined' && document.visibilityState === 'hidden'
      if (!isAutoRefreshPausedRef.current && !hidden) {
        void syncKatalog()
      }
    })

    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted || pendingSyncRef.current) {
        checkAndSyncIfChanged()
      } else {
        const latestId = getLatestKatalogChangeId()
        if (latestId && latestId !== lastSeenChangeIdRef.current) {
          checkAndSyncIfChanged()
        }
      }
    }

    document.addEventListener('visibilitychange', checkAndSyncIfChanged)
    window.addEventListener('focus', checkAndSyncIfChanged)
    window.addEventListener('pageshow', handlePageShow)

    return () => {
      unsubscribe()
      document.removeEventListener('visibilitychange', checkAndSyncIfChanged)
      window.removeEventListener('focus', checkAndSyncIfChanged)
      window.removeEventListener('pageshow', handlePageShow)
    }
  }, [syncKatalog])

  // Map kategoriId ke nama kategori
  const kategoriMap = useMemo(() => {
    const map = new Map<number, string>()
    kategoriList.forEach((k) => map.set(k.id, k.nama))
    return map
  }, [kategoriList])

  // Metrik statistik
  const stats = useMemo(() => {
    const total = menuList.length
    const aktif = menuList.filter((m) => m.aktif).length
    const nonaktif = total - aktif
    const stokMenipis = menuList.filter(
      (m) => m.aktif && m.stokBerjalan <= (m.stokMinimum || 0)
    ).length
    return { total, aktif, nonaktif, stokMenipis }
  }, [menuList])

  // Filter data sesuai kriteria
  const filteredMenu = useMemo(() => {
    return menuList.filter((item) => {
      // 1. Search Query (nama menu atau kode barcode)
      const matchSearch = matchesMenuSearchQuery(item, searchQuery)

      // 2. Kategori Filter
      const matchKategori =
        selectedKategoriId === 'all' || String(item?.kategoriId ?? '') === selectedKategoriId

      // 3. Status Filter
      let matchStatus = true
      if (selectedStatus === 'active') {
        matchStatus = item.aktif === true
      } else if (selectedStatus === 'inactive') {
        matchStatus = item.aktif === false
      } else if (selectedStatus === 'low_stock') {
        matchStatus = (item?.aktif === true) && (item?.stokBerjalan ?? 0) <= (item?.stokMinimum ?? 0)
      }

      return matchSearch && matchKategori && matchStatus
    })
  }, [menuList, searchQuery, selectedKategoriId, selectedStatus])

  // Pagination calculation
  const totalPages = Math.ceil(filteredMenu.length / PAGE_SIZE) || 1
  const safeCurrentPage = Math.min(currentPage, totalPages)
  const paginatedMenu = useMemo(() => {
    const start = (safeCurrentPage - 1) * PAGE_SIZE
    return filteredMenu.slice(start, start + PAGE_SIZE)
  }, [filteredMenu, safeCurrentPage])

  // Auto-buka modal edit jika diarahkan dengan search param editMenuId (misal dari restock inventaris)
  useEffect(() => {
    if (!searchParams.editMenuId) {
      autoEditHandledRef.current = null
      return
    }

    if (menuList.length === 0) return

    const targetId = Number(searchParams.editMenuId)
    if (autoEditHandledRef.current === targetId) return

    const targetMenu = menuList.find((m) => m.id === targetId)
    if (targetMenu) {
      autoEditHandledRef.current = targetId
      const timer = setTimeout(() => {
        setSelectedMenu(targetMenu)
        setInitialAksiStok(searchParams.aksi || 'MASUK')
        setIsModalOpen(true)
      }, 0)
      return () => clearTimeout(timer)
    }
  }, [searchParams.editMenuId, searchParams.aksi, menuList])

  const handleModalOpenChange = (open: boolean) => {
    setIsModalOpen(open)
    if (!open) {
      setInitialAksiStok('NONE')
      autoEditHandledRef.current = null
      if (searchParams.editMenuId) {
        void navigate({ to: '/menu', search: {}, replace: true })
      }
    }
  }

  const handleAdd = () => {
    setSelectedMenu(null)
    setInitialAksiStok('NONE')
    setIsModalOpen(true)
  }

  const handleEdit = (menu: MenuItem) => {
    setSelectedMenu(menu)
    setInitialAksiStok('NONE')
    setIsModalOpen(true)
  }

  const handleFormSuccess = () => {
    mutationEpochRef.current += 1
    if (!selectedMenu) {
      setCurrentPage(1)
    }
    if (searchParams.editMenuId) {
      void navigate({ to: '/menu', search: {}, replace: true })
    }
    void syncKatalog(true)
  }

  const handleToolbarSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter' || !searchQuery.trim()) return
    e.preventDefault()
    const lookup = findMenuByBarcodeExact(menuList, searchQuery)
    if (lookup.status === 'found') {
      setSelectedMenu(lookup.menu)
      setInitialAksiStok('MASUK')
      setIsModalOpen(true)
      beepAudioEngine.playSuccess()
      setSearchQuery('')
      return
    }
    if (lookup.status === 'inactive') {
      beepAudioEngine.playError()
      toast.error(`Menu "${lookup.menu.nama}" berstatus nonaktif.`)
      setSearchQuery('')
      return
    }
    if (lookup.status === 'not_found') {
      beepAudioEngine.playError()
      toast.error(`Barcode "${lookup.code}" tidak ditemukan di katalog menu.`)
      setSearchQuery('')
    }
  }

  const handleToggleAktif = async (item: MenuItem) => {
    const nextAktif = !item.aktif
    mutationEpochRef.current += 1
    ignoringLocalToggleRef.current = true
    try {
      setTogglingId(item.id)
      const updated = await katalogApi.updateMenu(item.id, {
        nama: item.nama,
        kodeBarcode: item.kodeBarcode ?? '',
        kategoriId: item.kategoriId ?? null,
        hargaJual: item.hargaJual,
        satuan: item.satuan || 'PCS',
        stokMinimum: item.stokMinimum ?? 0,
        fotoUrl: item.fotoUrl || '',
        aktif: nextAktif,
      })
      mutationEpochRef.current += 1
      setMenuList((prev) =>
        prev.map((m) => (m.id === item.id ? { ...m, ...updated, aktif: nextAktif } : m))
      )
      toast.success(
        nextAktif ? `Menu "${item.nama}" diaktifkan` : `Menu "${item.nama}" dinonaktifkan`
      )
    } catch (err: unknown) {
      const error = err as { response?: { data?: { message?: string } }; message?: string }
      const message =
        error.response?.data?.message || error.message || 'Gagal memperbarui status menu'
      toast.error(message)
    } finally {
      ignoringLocalToggleRef.current = false
      setTogglingId(null)
    }
  }

  const confirmDelete = async () => {
    const target = activeDeleteTarget
    if (!target) return
    mutationEpochRef.current += 1
    try {
      setIsDeleting(true)
      await katalogApi.deleteMenu(target.id)
      mutationEpochRef.current += 1
      toast.success(`Menu "${target.nama}" berhasil dihapus`)
      setDeleteTarget(null)
      await syncKatalog(true)
    } catch (err: unknown) {
      const error = err as { response?: { data?: { message?: string } }; message?: string }
      const message = error.response?.data?.message || error.message || 'Gagal menghapus menu'
      toast.error(message)
    } finally {
      setIsDeleting(false)
    }
  }

  return (
    <>
      <Header fixed>
        <HeaderBreadcrumb section='Katalog' title='Daftar Menu' />
        <HeaderActions />
      </Header>

      <Main className='space-y-6'>
        {/* Page Header */}
        <div className='flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between'>
          <div>
            <h1 className='text-2xl font-bold tracking-tight text-foreground'>
              Katalog Menu Kantin
            </h1>
            <p className='text-sm text-muted-foreground'>
              Kelola daftar menu, harga jual, kode barcode, dan status ketersediaan di kasir POS.
            </p>
          </div>
          <div className='flex flex-wrap items-center gap-2 self-start sm:self-auto'>
            <Button
              size='sm'
              variant='outline'
              onClick={() => setIsBatchModalOpen(true)}
              data-testid='btn-menu-batch-scan'
              className='gap-1.5 font-semibold'
            >
              <Barcode className='size-4 text-primary' />
              Mutasi Stok (Scan Barcode)
            </Button>
            <Button size='sm' onClick={handleAdd} className='gap-1.5 font-semibold'>
              <Plus className='size-4' />
              Tambah Menu
            </Button>
          </div>
        </div>

        {/* Ringkasan Widgets */}
        <MenuSummaryCards stats={stats} />

        {/* Filter Controls, Tabel, & Pagination */}
        <MenuTableCard
          loading={loading}
          kategoriList={kategoriList}
          kategoriMap={kategoriMap}
          filteredMenuCount={filteredMenu.length}
          paginatedMenu={paginatedMenu}
          searchQuery={searchQuery}
          selectedKategoriId={selectedKategoriId}
          selectedStatus={selectedStatus}
          safeCurrentPage={safeCurrentPage}
          totalPages={totalPages}
          pageSize={PAGE_SIZE}
          togglingId={togglingId}
          onSearchChange={(val) => {
            setSearchQuery(val)
            setCurrentPage(1)
          }}
          onSearchKeyDown={handleToolbarSearchKeyDown}
          onKategoriChange={(val) => {
            setSelectedKategoriId(val)
            setCurrentPage(1)
          }}
          onStatusChange={(val) => {
            setSelectedStatus(val)
            setCurrentPage(1)
          }}
          onResetFilters={() => {
            setSearchQuery('')
            setSelectedKategoriId('all')
            setSelectedStatus('all')
            setCurrentPage(1)
          }}
          onPageChange={setCurrentPage}
          onToggleAktif={(item) => void handleToggleAktif(item)}
          onEdit={handleEdit}
          onDelete={handleDeleteClick}
        />
      </Main>

      {/* Modal Form Tambah / Edit */}
      <MenuFormModal
        open={isModalOpen}
        onOpenChange={handleModalOpenChange}
        selectedMenu={selectedMenu}
        kategoriList={kategoriList}
        onSuccess={handleFormSuccess}
        initialAksiStok={initialAksiStok}
      />

      {/* Modal Mutasi Stok Batch (Scan Barcode, Issue #231) */}
      <MutasiStokBatchModal
        open={isBatchModalOpen}
        onOpenChange={setIsBatchModalOpen}
        menus={menuList}
        onSuccess={handleFormSuccess}
      />

      {/* Alert Dialog Konfirmasi Hapus Menu */}
      <MenuDeleteDialog
        open={Boolean(deleteTarget)}
        targetName={activeDeleteTarget?.nama}
        isDeleting={isDeleting}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />
    </>
  )
}
