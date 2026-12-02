import { TableToolbar } from '@/components/data-table'
import { useState, useEffect, useMemo, useRef, useCallback, useId } from 'react'
import {
  Tag,
  Plus,
  Loader2,
  Pencil,
  Trash2,
  AlertTriangle,
  UtensilsCrossed,
  CheckCircle2,
  EyeOff,
} from 'lucide-react'
import { Header } from '@/components/layout/header'
import { HeaderActions, HeaderBreadcrumb } from '@/components/layout/header-actions'
import { Main } from '@/components/layout/main'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Switch } from '@/components/ui/switch'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { toast } from 'sonner'
import { useIdleDialogStore } from '@/stores/use-idle-dialog-store'
import { katalogApi } from './api/katalog-api'
import { logKategoriAuditEvent } from './api/kategori-audit'
import { KategoriFormModal } from './kategori-form-modal'
import { sanitizeKategoriErrorMessage } from './kategori-error'
import {
  MENU_AUTO_REFRESH_INTERVAL_MS,
  getKategoriDeleteBlockedReason,
  mergeKategoriMenuCounts,
  notifyKategoriChanged,
  shouldPauseMenuAutoRefresh,
  sortCategoriesNewestFirst,
  subscribeKategoriChanges,
} from './menu-utils'
import type { KategoriItem } from './types'

async function fetchKategoriWithMenuCounts(
  previousList?: KategoriItem[],
  background = false
): Promise<KategoriItem[]> {
  const reqOpts = background
    ? { silent: true, skipIdleActivity: true }
    : undefined
  const [kategoris, menus] = await Promise.all([
    katalogApi.getKategoriList(false, reqOpts),
    katalogApi.getMenuList(undefined, false, reqOpts).catch(() => null),
  ])
  if (!Array.isArray(menus) && previousList && previousList.length > 0) {
    const prevMap = new Map(previousList.map((k) => [k.id, k.jumlahItem]))
    return kategoris.map((kat) => ({
      ...kat,
      jumlahItem: prevMap.get(kat.id),
    }))
  }
  return mergeKategoriMenuCounts(kategoris, menus)
}

export function KategoriPage() {
  const [kategoriList, setKategoriList] = useState<KategoriItem[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [selectedKategori, setSelectedKategori] = useState<KategoriItem | null>(null)

  // Dialog konfirmasi delete / nonaktifkan
  const [deleteTarget, setDeleteTarget] = useState<KategoriItem | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [activeDeleteTarget, setActiveDeleteTarget] = useState<KategoriItem | null>(null)
  const [togglingId, setTogglingId] = useState<number | null>(null)

  const [isDocumentHidden, setIsDocumentHidden] = useState(() =>
    typeof document !== 'undefined' ? document.visibilityState === 'hidden' : false
  )

  const syncSourceId = useId()
  const isMountedRef = useRef(true)
  const kategoriListRef = useRef<KategoriItem[]>([])
  const inFlightCountRef = useRef(0)
  const activeSyncIdRef = useRef(0)
  const mutationEpochRef = useRef(0)
  const lastSyncedAtRef = useRef<Date | null>(null)

  const handleDeleteClick = (kat: KategoriItem) => {
    const blockedReason = getKategoriDeleteBlockedReason(kat)
    if (blockedReason) {
      toast.error(blockedReason)
      void logKategoriAuditEvent({
        action: 'KATEGORI_DELETE_BLOCKED',
        kategoriId: kat.id,
        kategoriNama: kat.nama,
        detail: {
          alasan: blockedReason,
          jumlahItem: kat.jumlahItem,
        },
      })
      return
    }
    setDeleteTarget(kat)
    setActiveDeleteTarget(kat)
  }

  const isAutoRefreshPaused = shouldPauseMenuAutoRefresh({
    isModalOpen,
    hasDeleteTarget: Boolean(deleteTarget),
    isDeleting,
    togglingId,
    isDocumentHidden,
  })

  const commitKategoriData = useCallback((data: KategoriItem[]) => {
    kategoriListRef.current = data
    setKategoriList(sortCategoriesNewestFirst(data))
    lastSyncedAtRef.current = new Date()
  }, [])

  // Sinkronisasi latar belakang & pasca-mutasi tanpa mengganggu tampilan tabel dengan loading penuh
  const syncKategori = useCallback(
    async (force = false, background = !force) => {
      if (background && useIdleDialogStore.getState().open) {
        return
      }
      if (!force && inFlightCountRef.current > 0) {
        return
      }

      inFlightCountRef.current += 1
      const syncId = ++activeSyncIdRef.current
      const requestEpoch = mutationEpochRef.current

      try {
        const data = await fetchKategoriWithMenuCounts(
          kategoriListRef.current,
          background
        )
        if (!isMountedRef.current || syncId !== activeSyncIdRef.current) return
        if (!force && requestEpoch !== mutationEpochRef.current) return

        commitKategoriData(data)
      } catch {
        // Abaikan kegagalan sinkronisasi latar belakang agar tidak mengganggu antarmuka
      } finally {
        inFlightCountRef.current = Math.max(0, inFlightCountRef.current - 1)
      }
    },
    [commitKategoriData]
  )

  useEffect(() => {
    isMountedRef.current = true
    const init = async () => {
      inFlightCountRef.current += 1
      const syncId = ++activeSyncIdRef.current
      try {
        const data = await fetchKategoriWithMenuCounts(kategoriListRef.current)
        if (isMountedRef.current && syncId === activeSyncIdRef.current) {
          commitKategoriData(data)
        }
      } catch (err: unknown) {
        if (isMountedRef.current && syncId === activeSyncIdRef.current) {
          const error = err as { message?: string }
          toast.error(
            sanitizeKategoriErrorMessage(
              error.message || '',
              'Gagal memuat daftar kategori'
            )
          )
        }
      } finally {
        inFlightCountRef.current = Math.max(0, inFlightCountRef.current - 1)
        if (isMountedRef.current && inFlightCountRef.current === 0) {
          setLoading(false)
        }
      }
    }
    void init()
    return () => {
      isMountedRef.current = false
    }
  }, [commitKategoriData])

  // Pantau visibilitas tab agar auto-refresh berhenti saat tab tersembunyi
  useEffect(() => {
    const handleVisibilityChange = () => {
      const hidden = document.visibilityState === 'hidden'
      setIsDocumentHidden(hidden)

      if (hidden) return

      const pausedWithoutVisibility = shouldPauseMenuAutoRefresh({
        isModalOpen,
        hasDeleteTarget: Boolean(deleteTarget),
        isDeleting,
        togglingId,
        isDocumentHidden: false,
      })
      if (pausedWithoutVisibility) return

      const elapsedMs = lastSyncedAtRef.current
        ? Date.now() - lastSyncedAtRef.current.getTime()
        : Number.POSITIVE_INFINITY
      if (elapsedMs >= MENU_AUTO_REFRESH_INTERVAL_MS) {
        void syncKategori()
      }
    }

    document.addEventListener('visibilitychange', handleVisibilityChange)
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [isModalOpen, deleteTarget, isDeleting, togglingId, syncKategori])

  // Polling otomatis setiap 30 detik selalu aktif selama tidak dijeda
  useEffect(() => {
    if (isAutoRefreshPaused) return

    const timer = window.setInterval(() => {
      void syncKategori()
    }, MENU_AUTO_REFRESH_INTERVAL_MS)

    return () => {
      window.clearInterval(timer)
    }
  }, [isAutoRefreshPaused, syncKategori])

  // Dengarkan perubahan kategori dari tab atau komponen lain untuk sinkronisasi otomatis
  useEffect(() => {
    return subscribeKategoriChanges(() => {
      mutationEpochRef.current += 1
      void syncKategori(true, true)
    }, syncSourceId)
  }, [syncKategori, syncSourceId])

  // Filter kategori berdasarkan search
  const filteredKategori = useMemo(() => {
    return kategoriList.filter((k) =>
      k.nama.toLowerCase().includes(searchQuery.toLowerCase())
    )
  }, [kategoriList, searchQuery])

  // Metrik statistik
  const stats = useMemo(() => {
    const total = kategoriList.length
    const aktif = kategoriList.filter((k) => k.isActive !== false && k.aktif !== false).length
    const nonaktif = total - aktif
    return { total, aktif, nonaktif }
  }, [kategoriList])

  const handleEdit = (kategori: KategoriItem) => {
    setSelectedKategori(kategori)
    setIsModalOpen(true)
  }

  const handleAdd = () => {
    setSelectedKategori(null)
    setIsModalOpen(true)
  }

  const handleFormSuccess = useCallback(
    async (savedKategori?: KategoriItem) => {
      mutationEpochRef.current += 1
      if (savedKategori && typeof savedKategori === 'object') {
        const isUpdate = Boolean(selectedKategori)
        void logKategoriAuditEvent({
          action: isUpdate ? 'KATEGORI_UPDATE' : 'KATEGORI_CREATE',
          kategoriId: savedKategori.id,
          kategoriNama: savedKategori.nama,
          detail: {
            urutan: savedKategori.urutan,
            aktif: savedKategori.aktif ?? savedKategori.isActive,
          },
        })
        setKategoriList((prev) => {
          const exists = prev.some((k) => k.id === savedKategori.id)
          if (exists) {
            return prev.map((k) =>
              k.id === savedKategori.id
                ? {
                    ...k,
                    ...savedKategori,
                    jumlahItem: savedKategori.jumlahItem ?? k.jumlahItem,
                  }
                : k
            )
          }
          return [
            { ...savedKategori, jumlahItem: savedKategori.jumlahItem ?? 0 },
            ...prev,
          ]
        })
      }
      notifyKategoriChanged(syncSourceId)
      await syncKategori(true)
    },
    [selectedKategori, syncKategori, syncSourceId]
  )

  const handleToggleAktif = async (kat: KategoriItem) => {
    const currentAktif = kat.isActive !== false && kat.aktif !== false
    const nextAktif = !currentAktif
    mutationEpochRef.current += 1
    try {
      setTogglingId(kat.id)
      const updated = await katalogApi.updateKategori(kat.id, {
        nama: kat.nama,
        urutan: kat.urutan ?? 0,
        aktif: nextAktif,
      })
      mutationEpochRef.current += 1
      setKategoriList((prev) =>
        prev.map((k) =>
          k.id === kat.id
            ? {
                ...k,
                ...updated,
                jumlahItem: updated.jumlahItem ?? k.jumlahItem,
                isActive: nextAktif,
                aktif: nextAktif,
              }
            : k
        )
      )
      toast.success(
        nextAktif
          ? `Kategori "${kat.nama}" diaktifkan`
          : `Kategori "${kat.nama}" dinonaktifkan`
      )
      void logKategoriAuditEvent({
        action: 'KATEGORI_TOGGLE_STATUS',
        kategoriId: kat.id,
        kategoriNama: kat.nama,
        detail: {
          sebelum: currentAktif,
          sesudah: nextAktif,
        },
      })
      notifyKategoriChanged(syncSourceId)
      await syncKategori(true)
    } catch (err: unknown) {
      const error = err as { response?: { data?: { message?: string } }; message?: string }
      const rawMessage =
        error.response?.data?.message || error.message || ''
      toast.error(
        sanitizeKategoriErrorMessage(
          rawMessage,
          'Gagal memperbarui status kategori'
        )
      )
    } finally {
      setTogglingId(null)
    }
  }

  const confirmDelete = async () => {
    const target = activeDeleteTarget
    if (!target) return
    const latestTarget = kategoriList.find((k) => k.id === target.id) ?? target
    const blockedReason = getKategoriDeleteBlockedReason(latestTarget)
    if (blockedReason) {
      toast.error(blockedReason)
      void logKategoriAuditEvent({
        action: 'KATEGORI_DELETE_BLOCKED',
        kategoriId: latestTarget.id,
        kategoriNama: latestTarget.nama,
        detail: {
          alasan: blockedReason,
          jumlahItem: latestTarget.jumlahItem,
        },
      })
      setDeleteTarget(null)
      return
    }
    mutationEpochRef.current += 1
    try {
      setIsDeleting(true)
      await katalogApi.deleteKategori(target.id)
      mutationEpochRef.current += 1
      setKategoriList((prev) => prev.filter((k) => k.id !== target.id))
      toast.success(`Kategori "${target.nama}" berhasil dihapus`)
      void logKategoriAuditEvent({
        action: 'KATEGORI_DELETE',
        kategoriId: target.id,
        kategoriNama: target.nama,
        detail: {
          jumlahItem: latestTarget.jumlahItem ?? 0,
        },
      })
      setDeleteTarget(null)
      notifyKategoriChanged(syncSourceId)
      await syncKategori(true)
    } catch (err: unknown) {
      const error = err as { response?: { data?: { message?: string } }; message?: string }
      const rawMessage =
        error.response?.data?.message ||
        error.message ||
        ''
      toast.error(
        sanitizeKategoriErrorMessage(
          rawMessage,
          'Gagal menghapus kategori. Pastikan tidak ada menu terkait yang menggunakannya.'
        )
      )
    } finally {
      setIsDeleting(false)
    }
  }

  return (
    <>
      <Header fixed>
        <HeaderBreadcrumb section='Katalog' title='Kategori Menu' />
        <HeaderActions />
      </Header>

      <Main className='space-y-6'>
        {/* Page Header */}
        <div className='flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between'>
          <div>
            <h1 className='text-2xl font-bold tracking-tight text-foreground'>
              Manajemen Kategori Menu
            </h1>
            <p className='text-sm text-muted-foreground'>
              Kelola kelompok kategori makanan, minuman, dan snack pada kasir POS dan laporan.
            </p>
          </div>
          <Button size='sm' onClick={handleAdd} className='gap-1.5 self-start sm:self-auto font-semibold'>
            <Plus className='size-4' />
            Tambah Kategori
          </Button>
        </div>

        {/* Ringkasan Widget */}
        <div className='grid grid-cols-1 gap-4 sm:grid-cols-3'>
          <Card>
            <CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2 gap-2'>
              <CardTitle className='text-sm font-medium text-muted-foreground min-w-0 truncate'>
                Total Kategori
              </CardTitle>
              <div className='flex size-9 shrink-0 items-center justify-center rounded-lg border border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-900/60 dark:bg-sky-950/40 dark:text-sky-300'>
                <Tag className='size-4' />
              </div>
            </CardHeader>
            <CardContent>
              <div className='text-2xl font-bold tracking-tight text-foreground tabular-nums'>
                {stats.total}
              </div>
              <p className='mt-1 text-xs text-muted-foreground'>Kelompok menu terdaftar</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2 gap-2'>
              <CardTitle className='text-sm font-medium text-muted-foreground min-w-0 truncate'>
                Kategori Aktif
              </CardTitle>
              <div className='flex size-9 shrink-0 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300'>
                <CheckCircle2 className='size-4' />
              </div>
            </CardHeader>
            <CardContent>
              <div className='text-2xl font-bold tracking-tight text-emerald-600 dark:text-emerald-400 tabular-nums'>
                {stats.aktif}
              </div>
              <p className='mt-1 text-xs text-muted-foreground'>Aktif di kasir & laporan</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2 gap-2'>
              <CardTitle className='text-sm font-medium text-muted-foreground min-w-0 truncate'>
                Nonaktif
              </CardTitle>
              <div className='flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-muted/50 text-muted-foreground'>
                <EyeOff className='size-4' />
              </div>
            </CardHeader>
            <CardContent>
              <div className='text-2xl font-bold tracking-tight text-muted-foreground tabular-nums'>
                {stats.nonaktif}
              </div>
              <p className='mt-1 text-xs text-muted-foreground'>Tidak digunakan</p>
            </CardContent>
          </Card>
        </div>

        {/* Search & Table Card */}
        <Card className='gap-0 py-0 overflow-hidden'>
          <div className='p-4 border-b border-border'>
            <TableToolbar
              searchPlaceholder='Cari nama kategori...'
              searchValue={searchQuery}
              onSearchChange={setSearchQuery}
              isFiltered={Boolean(searchQuery)}
              onReset={() => setSearchQuery('')}
            />
          </div>

          <CardContent className='p-0'>
            <Table>
              <TableHeader>
                <TableRow className='bg-muted/50 hover:bg-muted/50 border-b border-border'>
                  <TableHead className='w-20 text-center text-xs font-semibold text-muted-foreground uppercase tracking-wider ps-6'>
                    No.
                  </TableHead>
                  <TableHead className='text-xs font-semibold text-muted-foreground uppercase tracking-wider ps-2'>
                    Nama Kategori
                  </TableHead>
                  <TableHead className='w-36 text-center text-xs font-semibold text-muted-foreground uppercase tracking-wider'>
                    Menu Terkait
                  </TableHead>
                  <TableHead className='w-28 text-center text-xs font-semibold text-muted-foreground uppercase tracking-wider'>
                    Status
                  </TableHead>
                  <TableHead className='w-36 text-right text-xs font-semibold text-muted-foreground uppercase tracking-wider pe-6'>
                    Aksi
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow className='hover:bg-transparent border-b-0'>
                    <TableCell colSpan={5} className='h-32 text-center text-muted-foreground px-6'>
                      <div className='flex flex-col items-center justify-center gap-2'>
                        <Loader2 className='size-6 animate-spin text-muted-foreground' />
                        <span className='text-xs'>Memuat kategori menu...</span>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : filteredKategori.length === 0 ? (
                  <TableRow className='hover:bg-transparent border-b-0'>
                    <TableCell colSpan={5} className='h-32 text-center text-muted-foreground px-6'>
                      <div className='flex flex-col items-center justify-center gap-1.5'>
                        <Tag className='size-8 text-muted-foreground/40' />
                        <p className='font-semibold text-foreground'>Tidak ada kategori ditemukan</p>
                        <p className='text-xs text-muted-foreground'>
                          {searchQuery
                            ? 'Coba gunakan kata kunci pencarian lainnya'
                            : 'Mulai dengan menambahkan kategori menu baru'}
                        </p>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredKategori.map((kat, idx) => {
                    const isAktif = kat.isActive !== false && kat.aktif !== false
                    const deleteBlockedReason = getKategoriDeleteBlockedReason(kat)
                    const isDeleteDisabled = Boolean(deleteBlockedReason)
                    const deleteButtonTitle = deleteBlockedReason || 'Hapus Kategori'

                    return (
                      <TableRow
                        key={kat.id}
                        className='border-b border-border last:border-b-0 hover:bg-muted/30 transition-colors'
                      >
                        <TableCell className='text-center py-3.5 text-xs font-medium text-muted-foreground tabular-nums ps-6'>
                          {idx + 1}
                        </TableCell>
                        <TableCell className='py-3.5 font-semibold text-foreground text-sm ps-2'>
                          <div className='flex items-center gap-2'>
                            <span>{kat.nama}</span>
                          </div>
                        </TableCell>
                        <TableCell className='text-center py-3.5'>
                          <Badge
                            variant='outline'
                            className='rounded-full border border-border bg-muted/40 text-foreground font-medium text-xs px-2.5 py-0.5 gap-1'
                          >
                            <UtensilsCrossed className='size-3 text-muted-foreground' />
                            <span className='tabular-nums'>
                              {kat.jumlahItem !== undefined ? `${kat.jumlahItem} menu` : 'Belum diverifikasi'}
                            </span>
                          </Badge>
                        </TableCell>
                        <TableCell className='text-center py-3.5'>
                          {isAktif ? (
                            <Badge
                              variant='outline'
                              className='rounded-full border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300 text-xs font-medium px-2.5 py-0.5'
                            >
                              Aktif
                            </Badge>
                          ) : (
                            <Badge
                              variant='outline'
                              className='rounded-full border-border bg-muted/50 text-muted-foreground text-xs font-medium px-2.5 py-0.5'
                            >
                              Nonaktif
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className='text-right py-3.5 pe-6'>
                          <div className='flex items-center justify-end gap-1.5'>
                            <Switch
                              checked={isAktif}
                              disabled={togglingId === kat.id}
                              onCheckedChange={() => void handleToggleAktif(kat)}
                              aria-label={isAktif ? `Nonaktifkan ${kat.nama}` : `Aktifkan ${kat.nama}`}
                              title={isAktif ? 'Nonaktifkan Kategori' : 'Aktifkan Kategori'}
                              className='me-1 border border-slate-300 dark:border-slate-700 data-[state=checked]:border-emerald-600 data-[state=checked]:bg-emerald-600 dark:data-[state=checked]:border-emerald-500 dark:data-[state=checked]:bg-emerald-500 data-[state=unchecked]:bg-slate-200 dark:data-[state=unchecked]:bg-slate-700 [&_[data-slot=switch-thumb]]:bg-white dark:[&_[data-slot=switch-thumb]]:bg-white'
                            />
                            <Button
                              variant='ghost'
                              size='icon'
                              className='size-8 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted'
                              onClick={() => handleEdit(kat)}
                              title='Ubah Kategori'
                            >
                              <Pencil className='size-4' />
                            </Button>
                            <span title={deleteButtonTitle} className='inline-flex'>
                              <Button
                                variant='ghost'
                                size='icon'
                                disabled={isDeleteDisabled}
                                className='size-8 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 disabled:opacity-40'
                                onClick={() => handleDeleteClick(kat)}
                                aria-label={
                                  isDeleteDisabled
                                    ? deleteButtonTitle
                                    : `Hapus ${kat.nama}`
                                }
                              >
                                <Trash2 className='size-4' />
                              </Button>
                            </span>
                          </div>
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </Main>

      {/* Modal Form Tambah / Edit */}
      <KategoriFormModal
        open={isModalOpen}
        onOpenChange={setIsModalOpen}
        selectedKategori={selectedKategori}
        onSuccess={handleFormSuccess}
      />

      {/* Alert Dialog Konfirmasi Hapus Kategori */}
      <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent className='max-w-md'>
          <AlertDialogHeader>
            <div className='flex items-center gap-2.5'>
              <div className='flex size-10 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300'>
                <AlertTriangle className='size-5' />
              </div>
              <AlertDialogTitle className='text-lg font-bold'>
                Hapus Kategori?
              </AlertDialogTitle>
            </div>
            <AlertDialogDescription asChild>
              <div className='space-y-2 pt-2 text-xs text-muted-foreground'>
                <p>
                  Apakah Anda yakin ingin menghapus kategori{' '}
                  <strong className='text-foreground'>{activeDeleteTarget?.nama}</strong>?
                </p>
                {activeDeleteTarget && (activeDeleteTarget.jumlahItem ?? 0) > 0 ? (
                  <div className='flex items-start gap-2.5 rounded-xl border border-destructive/20 bg-destructive/10 p-3 text-xs text-destructive'>
                    <AlertTriangle className='size-4 shrink-0 mt-0.5' />
                    <span>
                      Kategori ini masih memiliki{' '}
                      <strong>{activeDeleteTarget.jumlahItem} menu terkait</strong> sehingga tidak dapat
                      dihapus. Pindahkan atau hapus menu terkait terlebih dahulu.
                    </span>
                  </div>
                ) : (
                  <p className='text-xs text-muted-foreground'>
                    Kategori yang dihapus akan dihilangkan dari daftar kategori maupun tab kasir POS.
                  </p>
                )}
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className='gap-2 sm:gap-2.5 pt-2'>
            <AlertDialogCancel disabled={isDeleting}>
              Batal
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault()
                void confirmDelete()
              }}
              disabled={isDeleting || Boolean(getKategoriDeleteBlockedReason(activeDeleteTarget))}
              className='bg-destructive text-destructive-foreground hover:bg-destructive/90 font-semibold'
            >
              {isDeleting ? 'Menghapus...' : 'Ya, Hapus'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
