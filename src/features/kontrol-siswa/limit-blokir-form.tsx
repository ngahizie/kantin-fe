import { useState, useEffect, Component, type ReactNode, type ErrorInfo } from 'react'
import {
  Check,
  DollarSign,
  Tag,
  UtensilsCrossed,
  Search,
  RotateCcw,
  Smartphone,
  PhoneOff,
  ShieldBan,
} from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Checkbox } from '@/components/ui/checkbox'
import { Badge } from '@/components/ui/badge'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { toast } from 'sonner'
import { katalogApi } from '@/features/katalog/api/katalog-api'
import { kontrolSiswaApi } from './api/kontrol-siswa-api'
import { formatRupiah } from '@/lib/formatters'
import {
  type KartuSiswaMock,
  type MenuItemMock,
  type KategoriMock,
} from '@/types/kantin'
import {
  MAX_ALASAN_BLOKIR_LENGTH,
  MIN_LIMIT_HARIAN,
  MAX_LIMIT_HARIAN,
} from './types'

interface LimitBlokirFormProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  student: KartuSiswaMock | null
  onSaveSuccess: (updatedStudent: KartuSiswaMock) => void
}

const PRESET_LIMITS = [15000, 25000, 35000, 50000]

interface LimitBlokirFormContentProps {
  student: KartuSiswaMock
  categories: KategoriMock[]
  menuList: MenuItemMock[]
  onClose: () => void
  onSaveSuccess: (updatedStudent: KartuSiswaMock) => void
}

function LimitBlokirFormContent({
  student,
  categories,
  menuList,
  onClose,
  onSaveSuccess,
}: LimitBlokirFormContentProps) {
  const hasLimitInitial = student.limit_harian_enabled !== false && (student.limit_harian ?? 0) > 0
  const [limitEnabled, setLimitEnabled] = useState(hasLimitInitial)
  const [limitNominal, setLimitNominal] = useState<string>(
    student.limit_harian ? student.limit_harian.toString() : '25000'
  )
  const [blockedCategoryIds, setBlockedCategoryIds] = useState<number[]>(
    Array.isArray(student.blocked_categories) ? student.blocked_categories : []
  )
  const [blockedItemIds, setBlockedItemIds] = useState<number[]>(
    Array.isArray(student.blocked_items) ? student.blocked_items : []
  )
  const [initialBlockedCategoryIds, setInitialBlockedCategoryIds] = useState<number[]>(
    Array.isArray(student.blocked_categories) ? student.blocked_categories : []
  )
  const [initialBlockedItemIds, setInitialBlockedItemIds] = useState<number[]>(
    Array.isArray(student.blocked_items) ? student.blocked_items : []
  )
  const [cardBlocked, setCardBlocked] = useState<boolean>(Boolean(student.is_blocked))
  const [initialCardBlocked, setInitialCardBlocked] = useState<boolean>(
    Boolean(student.is_blocked)
  )
  const [alasanBlokir, setAlasanBlokir] = useState<string>(student.alasan_blokir || '')
  const [initialAlasanBlokir, setInitialAlasanBlokir] = useState<string>(
    student.alasan_blokir || ''
  )
  const [menuSearch, setMenuSearch] = useState('')
  const [menuCatFilter, setMenuCatFilter] = useState<number | 'ALL'>('ALL')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isLoadingStatus, setIsLoadingStatus] = useState(true)

  const applyKontrolData = (kontrol: {
    adaLimit?: boolean
    limitHarian?: number | null
    menuDiblokir?: number[] | null
    kategoriDiblokir?: number[] | null
    diblokir?: boolean
    alasanBlokir?: string | null
  }) => {
    const hasLimit = Boolean(kontrol.adaLimit && (kontrol.limitHarian ?? 0) > 0)
    const liveItems: number[] = Array.isArray(kontrol.menuDiblokir)
      ? kontrol.menuDiblokir
      : []
    const liveCats: number[] = Array.isArray(kontrol.kategoriDiblokir)
      ? kontrol.kategoriDiblokir
      : []
    const liveBlocked = Boolean(kontrol.diblokir)
    const liveAlasan = String(kontrol.alasanBlokir || '')

    setLimitEnabled(hasLimit)
    setLimitNominal(kontrol.limitHarian ? kontrol.limitHarian.toString() : '0')
    setBlockedItemIds(liveItems)
    setInitialBlockedItemIds(liveItems)
    setBlockedCategoryIds(liveCats)
    setInitialBlockedCategoryIds(liveCats)
    setCardBlocked(liveBlocked)
    setInitialCardBlocked(liveBlocked)
    setAlasanBlokir(liveAlasan)
    setInitialAlasanBlokir(liveAlasan)
  }

  // Ambil data kontrol riil terkini dari Backend saat modal dibuka
  useEffect(() => {
    let isMounted = true
    const fetchLiveStatus = async () => {
      setIsLoadingStatus(true)
      try {
        const res = await kontrolSiswaApi.getBySiswaId(student.siswa_id)
        if (isMounted && res.data?.data) {
          applyKontrolData(res.data.data)
        }
      } catch {
        // Fallback memakai data student bawaan bila query kontrol gagal
      } finally {
        if (isMounted) {
          setIsLoadingStatus(false)
        }
      }
    }

    void fetchLiveStatus()
    return () => {
      isMounted = false
    }
  }, [student.siswa_id])

  const handleToggleCategory = (catId: number) => {
    setBlockedCategoryIds((prev) =>
      prev.includes(catId) ? prev.filter((id) => id !== catId) : [...prev, catId]
    )
  }

  const handleToggleItem = (itemId: number) => {
    setBlockedItemIds((prev) =>
      prev.includes(itemId) ? prev.filter((id) => id !== itemId) : [...prev, itemId]
    )
  }

  const handleResetToDefault = () => {
    setCardBlocked(false)
    setAlasanBlokir('')
    setLimitEnabled(false)
    setLimitNominal('0')
    setBlockedCategoryIds([])
    setBlockedItemIds([])
    toast.info('Form dikembalikan ke kondisi aktif tanpa batas')
  }

  const filteredMenuItems = menuList.filter((item) => {
    const itemCatId = (item as unknown as { kategoriId?: number }).kategoriId ?? item.kategori_id
    const itemCatNama = item.kategori_nama || categories.find((c) => c.id === itemCatId)?.nama || ''
    const itemNama = item.nama || ''

    const matchCat = menuCatFilter === 'ALL' || itemCatId === menuCatFilter
    const matchText =
      !menuSearch ||
      itemNama.toLowerCase().includes(menuSearch.toLowerCase()) ||
      itemCatNama.toLowerCase().includes(menuSearch.toLowerCase())
    return matchCat && matchText
  })

  const nominalLimitNum = limitEnabled ? Math.round(Math.max(0, Number(limitNominal) || 0)) : 0
  const isValidNominal =
    !limitEnabled || (nominalLimitNum >= MIN_LIMIT_HARIAN && nominalLimitNum <= MAX_LIMIT_HARIAN)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!isValidNominal || isSubmitting || isLoadingStatus) return

    setIsSubmitting(true)

    try {
      const itemsToBlock = blockedItemIds.filter(
        (id) => !initialBlockedItemIds.includes(id)
      )
      const itemsToUnblock = initialBlockedItemIds.filter(
        (id) => !blockedItemIds.includes(id)
      )
      const catsToBlock = blockedCategoryIds.filter(
        (id) => !initialBlockedCategoryIds.includes(id)
      )
      const catsToUnblock = initialBlockedCategoryIds.filter(
        (id) => !blockedCategoryIds.includes(id)
      )

      const blockChanged =
        cardBlocked !== initialCardBlocked ||
        (cardBlocked && alasanBlokir.trim() !== initialAlasanBlokir.trim())

      const resolvedAlasan = cardBlocked
        ? alasanBlokir.trim() || 'Diblokir oleh Admin Sekolah'
        : 'Blokir dibuka oleh Admin Sekolah'

      interface MutationTask {
        label: string
        execute: () => Promise<unknown>
      }

      const tasks: MutationTask[] = []

      if (blockChanged) {
        tasks.push({
          label: cardBlocked ? 'Pemblokiran kartu RFID' : 'Buka blokir kartu RFID',
          execute: () =>
            kontrolSiswaApi.setBlokirKartu({
              subjekTipe: 'SISWA',
              siswaId: student.siswa_id,
              diblokir: cardBlocked,
              alasan: resolvedAlasan,
            }),
        })
      }

      tasks.push({
        label: limitEnabled
          ? `Set limit harian ${formatRupiah(nominalLimitNum)}`
          : 'Hapus limit harian',
        execute: () =>
          kontrolSiswaApi.setLimitHarian({
            subjekTipe: 'SISWA',
            siswaId: student.siswa_id,
            nominal: limitEnabled ? nominalLimitNum : null,
          }),
      })

      for (const id of itemsToBlock) {
        const itemObj = menuList.find((m) => m.id === id)
        tasks.push({
          label: `Blokir menu "${itemObj?.nama || `ID ${id}`}"`,
          execute: () =>
            kontrolSiswaApi.setBlokirItem({
              subjekTipe: 'SISWA',
              siswaId: student.siswa_id,
              menuId: id,
              diblokir: true,
            }),
        })
      }

      for (const id of itemsToUnblock) {
        const itemObj = menuList.find((m) => m.id === id)
        tasks.push({
          label: `Buka blokir menu "${itemObj?.nama || `ID ${id}`}"`,
          execute: () =>
            kontrolSiswaApi.setBlokirItem({
              subjekTipe: 'SISWA',
              siswaId: student.siswa_id,
              menuId: id,
              diblokir: false,
            }),
        })
      }

      for (const id of catsToBlock) {
        const catObj = categories.find((c) => c.id === id)
        tasks.push({
          label: `Blokir kategori "${catObj?.nama || `ID ${id}`}"`,
          execute: () =>
            kontrolSiswaApi.setBlokirItem({
              subjekTipe: 'SISWA',
              siswaId: student.siswa_id,
              kategoriId: id,
              diblokir: true,
            }),
        })
      }

      for (const id of catsToUnblock) {
        const catObj = categories.find((c) => c.id === id)
        tasks.push({
          label: `Buka blokir kategori "${catObj?.nama || `ID ${id}`}"`,
          execute: () =>
            kontrolSiswaApi.setBlokirItem({
              subjekTipe: 'SISWA',
              siswaId: student.siswa_id,
              kategoriId: id,
              diblokir: false,
            }),
        })
      }

      const results = await Promise.allSettled(tasks.map((t) => t.execute()))
      const failed = results
        .map((res, i) => ({ res, task: tasks[i] }))
        .filter(
          (entry): entry is { res: PromiseRejectedResult; task: MutationTask } =>
            entry.res.status === 'rejected'
        )

      if (failed.length === 0) {
        const updatedStudent: KartuSiswaMock = {
          ...student,
          is_blocked: cardBlocked,
          alasan_blokir: cardBlocked ? resolvedAlasan : null,
          limit_harian: nominalLimitNum,
          limit_harian_enabled: limitEnabled,
          blocked_items: blockedItemIds,
          blocked_categories: blockedCategoryIds,
          updated_at: new Date().toISOString(),
        }

        toast.success(`Pengaturan kontrol untuk ${student.nama} berhasil disimpan!`, {
          description: 'Status kartu, limit belanja, dan larangan menu langsung aktif di kasir.',
        })

        onClose()
        onSaveSuccess(updatedStudent)
      } else if (failed.length === tasks.length) {
        const firstErr = failed[0].res.reason as
          | { response?: { data?: { message?: string } } }
          | undefined
        const errorMsg =
          firstErr?.response?.data?.message ||
          'Gagal menyimpan seluruh pengaturan kontrol siswa ke backend.'
        toast.error(errorMsg)
      } else {
        const failedLabels = failed
          .map((f) => f.task.label)
          .slice(0, 3)
          .join(', ')
        const extraText =
          failed.length > 3 ? ` dan ${failed.length - 3} mutasi lainnya` : ''
        toast.warning(
          `Sebagian pengaturan berhasil disimpan (${tasks.length - failed.length}/${tasks.length}), namun gagal pada: ${failedLabels}${extraText}. Silakan periksa kembali.`
        )
        // Sinkronkan state lokal & tabel induk dengan kondisi riil di backend setelah gagal sebagian
        try {
          const refreshed = await kontrolSiswaApi.getBySiswaId(student.siswa_id)
          if (refreshed.data?.data) {
            applyKontrolData(refreshed.data.data)
          }
        } catch {
          // Abaikan jika refresh status gagal
        }
      }
    } catch (err: unknown) {
      const errorMsg =
        (err as { response?: { data?: { message?: string } } })?.response?.data
          ?.message || 'Gagal menyimpan pengaturan kontrol siswa ke backend.'
      toast.error(errorMsg)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <>
        <DialogHeader>
          <div className='flex items-center justify-between'>
            <DialogTitle className='text-lg font-bold text-foreground'>
              Atur Limit & Blokir Menu Siswa
            </DialogTitle>
            {isLoadingStatus && (
              <Badge variant='secondary' className='border-0 bg-primary/10 text-primary text-[10px] animate-pulse'>
                Sinkronisasi data server...
              </Badge>
            )}
          </div>
          <DialogDescription className='text-sm text-muted-foreground'>
            Perwalian Admin Sekolah atas nama orang tua yang belum memakai aplikasi mobile
          </DialogDescription>
        </DialogHeader>

        {/* Profil Siswa Header Card */}
        <div className='rounded-xl border border-border bg-muted/30 p-4 space-y-3'>
          <div className='flex flex-col sm:flex-row sm:items-center justify-between gap-3'>
            <div className='flex items-center gap-3 min-w-0'>
              <Avatar className='h-12 w-12 shrink-0'>
                <AvatarImage
                  src={student.foto_url || undefined}
                  alt={student.nama}
                  className='object-cover'
                />
                <AvatarFallback className='text-sm font-semibold'>
                  {student.nama
                    .trim()
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((p) => p[0] ?? '')
                    .join('')
                    .toUpperCase() || 'S'}
                </AvatarFallback>
              </Avatar>
              <div className='min-w-0 flex-1'>
                <p className='font-bold text-sm text-foreground truncate'>{student.nama}</p>
                <p className='text-xs text-muted-foreground font-mono tabular-nums'>
                  NIS: {student.nis} • Kelas: {student.kelas}
                </p>
                <div className='flex flex-wrap items-center gap-1.5 mt-1'>
                  {student.parent_app_registered ? (
                    <Badge
                      variant='outline'
                      className='rounded-full border px-2 py-0.5 text-[10px] font-medium gap-1 text-emerald-700 bg-emerald-50 border-emerald-200 dark:text-emerald-300 dark:bg-emerald-950/40 dark:border-emerald-900/60'
                    >
                      <Smartphone className='h-3 w-3' /> Terhubung Aplikasi Mobile
                    </Badge>
                  ) : (
                    <Badge
                      variant='outline'
                      className='rounded-full border px-2 py-0.5 text-[10px] font-medium gap-1 text-amber-700 bg-amber-50 border-amber-200 dark:text-amber-300 dark:bg-amber-950/40 dark:border-amber-900/60'
                    >
                      <PhoneOff className='h-3 w-3' /> Ortu Belum Pakai App (Perwalian Admin)
                    </Badge>
                  )}
                  <span className='text-[11px] text-muted-foreground font-mono tabular-nums'>
                    RFID: {student.uid}
                  </span>
                </div>
              </div>
            </div>

            <div className='sm:text-right shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-border'>
              <p className='text-[10px] text-muted-foreground uppercase tracking-wider font-semibold'>
                Saldo Digital
              </p>
              <p className='text-base font-bold font-mono text-emerald-600 dark:text-emerald-400 tabular-nums'>
                {formatRupiah(student.saldo)}
              </p>
              <p className='text-[10px] text-muted-foreground tabular-nums'>
                Belanja hari ini: {formatRupiah(student.belanja_hari_ini)}
              </p>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className='space-y-5 pt-1'>
          {/* BAGIAN 0: BLOKIR KARTU RFID SISWA (INSTAN) */}
          <div className='rounded-xl border border-border bg-muted/30 p-4 space-y-3'>
            <div className='flex items-center justify-between gap-3'>
              <div className='space-y-0.5'>
                <Label htmlFor='blokir-kartu-switch' className='text-sm font-bold flex items-center gap-2'>
                  <ShieldBan className='h-4 w-4 text-destructive' />
                  Blokir Kartu RFID Siswa
                </Label>
                <p className='text-xs text-muted-foreground'>
                  Blokir seketika jika kartu siswa hilang, rusak, atau diminta oleh orang tua
                </p>
              </div>
              <Switch
                id='blokir-kartu-switch'
                checked={cardBlocked}
                onCheckedChange={setCardBlocked}
              />
            </div>

            {cardBlocked && (
              <div className='pt-3 space-y-2 border-t border-border'>
                <div className='flex items-center justify-between'>
                  <Label htmlFor='alasanBlokirKartu' className='text-xs font-medium'>
                    Alasan Pemblokiran Kartu
                  </Label>
                  <span className='text-[10px] text-muted-foreground tabular-nums'>
                    {alasanBlokir.length}/{MAX_ALASAN_BLOKIR_LENGTH} karakter
                  </span>
                </div>
                <Input
                  id='alasanBlokirKartu'
                  value={alasanBlokir}
                  maxLength={MAX_ALASAN_BLOKIR_LENGTH}
                  onChange={(e) => setAlasanBlokir(e.target.value.slice(0, MAX_ALASAN_BLOKIR_LENGTH))}
                  placeholder='Contoh: Kartu hilang / Permintaan orang tua siswa'
                  className='text-xs'
                />
                <p className='text-[11px] text-rose-600 dark:text-rose-400'>
                  Kartu yang diblokir akan langsung ditolak saat di-tap di seluruh perangkat kasir.
                </p>
              </div>
            )}
          </div>

          {/* BAGIAN 1: PENGATURAN LIMIT BELANJA HARIAN */}
          <div className='rounded-xl border border-border bg-muted/30 p-4 space-y-3'>
            <div className='flex items-center justify-between gap-3'>
              <div className='space-y-0.5'>
                <Label htmlFor='limit-switch' className='text-sm font-bold flex items-center gap-2'>
                  <DollarSign className='h-4 w-4 text-primary' />
                  Batas Belanja Harian
                </Label>
                <p className='text-xs text-muted-foreground'>
                  Batasi jumlah maksimal uang yang dapat dibelanjakan siswa per hari
                </p>
              </div>
              <Switch
                id='limit-switch'
                checked={limitEnabled}
                onCheckedChange={setLimitEnabled}
              />
            </div>

            {limitEnabled ? (
              <div className='pt-3 space-y-3 border-t border-border'>
                <div className='flex flex-wrap items-center gap-2'>
                  <span className='text-xs text-muted-foreground font-medium'>Pilihan Cepat:</span>
                  {PRESET_LIMITS.map((amount) => (
                    <Button
                      key={amount}
                      type='button'
                      size='sm'
                      variant={nominalLimitNum === amount ? 'default' : 'outline'}
                      onClick={() => setLimitNominal(amount.toString())}
                      className='h-7 text-xs px-2.5 font-mono tabular-nums'
                    >
                      {formatRupiah(amount)}
                    </Button>
                  ))}
                </div>

                <div className='space-y-1.5'>
                  <Label htmlFor='customLimit' className='text-xs font-medium'>
                    Jumlah Batas Harian (Rp) *
                  </Label>
                  <div className='relative'>
                    <span className='absolute left-3 top-2.5 text-xs font-bold text-muted-foreground'>
                      Rp
                    </span>
                    <Input
                      id='customLimit'
                      value={limitNominal}
                      maxLength={12}
                      onChange={(e) => setLimitNominal(e.target.value.replace(/\D/g, ''))}
                      placeholder='25000'
                      className='pl-9 font-mono text-sm font-semibold tabular-nums'
                    />
                  </div>
                  {!isValidNominal && (
                    <p className='text-[11px] text-destructive'>
                      {nominalLimitNum < MIN_LIMIT_HARIAN
                        ? `Batas belanja harian minimal ${formatRupiah(MIN_LIMIT_HARIAN)}`
                        : `Batas belanja harian maksimal ${formatRupiah(MAX_LIMIT_HARIAN)}`}
                    </p>
                  )}
                </div>

                <div className='rounded-lg border border-blue-200 bg-blue-50 p-2.5 text-xs text-blue-900 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-200'>
                  <span>
                    Jika belanja hari ini melebihi{' '}
                    <strong className='tabular-nums'>{formatRupiah(nominalLimitNum)}</strong>, kasir akan otomatis menolak
                    transaksi dengan pesan <em>"Melebihi limit harian"</em>.
                  </span>
                </div>
              </div>
            ) : (
              <div className='text-xs text-muted-foreground bg-background p-2.5 rounded-lg flex items-center gap-2 border border-border'>
                <Check className='h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400' />
                <span>
                  <strong>Tanpa Batasan:</strong> Siswa dapat jajan bebas selama saldo kartu masih mencukupi.
                </span>
              </div>
            )}
          </div>
          <div className='rounded-xl border border-border bg-muted/30 p-4 space-y-3'>
            <div className='space-y-0.5'>
              <Label className='text-sm font-bold flex items-center gap-2'>
                <Tag className='h-4 w-4 text-amber-500' />
                Pantangan Kategori Makanan
              </Label>
              <p className='text-xs text-muted-foreground'>
                Memilih kategori akan melarang <strong>semua makanan</strong> di dalam kelompok tersebut
              </p>
            </div>

            <div className='grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1'>
              {categories.map((kat) => {
                const isBlocked = blockedCategoryIds.includes(kat.id)
                return (
                  <div
                    key={kat.id}
                    onClick={() => handleToggleCategory(kat.id)}
                    className={`flex items-center justify-between p-2.5 rounded-lg border cursor-pointer transition-colors select-none ${
                      isBlocked
                        ? 'border-destructive/40 bg-destructive/10'
                        : 'border-border bg-background hover:bg-muted/40'
                    }`}
                  >
                    <div className='flex items-center gap-2.5 pointer-events-none'>
                      <Checkbox checked={isBlocked} tabIndex={-1} aria-hidden='true' />
                      <span className='text-xs font-semibold text-foreground'>
                        {kat.nama}
                      </span>
                    </div>

                    <Badge
                      variant='outline'
                      className={
                        isBlocked
                          ? 'rounded-full border px-2 py-0 text-[10px] font-medium text-rose-700 bg-rose-50 border-rose-200 dark:text-rose-300 dark:bg-rose-950/40 dark:border-rose-900/60'
                          : 'rounded-full border px-2 py-0 text-[10px] font-medium text-muted-foreground bg-muted/50 border-border'
                      }
                    >
                      {isBlocked ? 'Diblokir' : 'Diizinkan'}
                    </Badge>
                  </div>
                )
              })}
            </div>
          </div>

          {/* BAGIAN 3: BLOKIR ITEM MENU SPESIFIK */}
          <div className='rounded-xl border border-border bg-muted/30 p-4 space-y-3'>
            <div className='flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2'>
              <div className='space-y-0.5'>
                <Label className='text-sm font-bold flex items-center gap-2'>
                  <UtensilsCrossed className='h-4 w-4 text-destructive' />
                  Pantangan Menu Makanan Tertentu
                </Label>
                <p className='text-xs text-muted-foreground'>
                  Pilih jajanan tertentu yang dilarang (misal: "Kopi Botol", "Es Teh Manis")
                </p>
              </div>

              {blockedItemIds.length > 0 && (
                <Badge
                  variant='outline'
                  className='rounded-full border px-2.5 py-0.5 text-xs font-medium tabular-nums text-rose-700 bg-rose-50 border-rose-200 dark:text-rose-300 dark:bg-rose-950/40 dark:border-rose-900/60'
                >
                  {blockedItemIds.length} Menu Dilarang
                </Badge>
              )}
            </div>

            {/* Pencarian dan Filter Tab Kategori */}
            <div className='flex flex-col sm:flex-row gap-2 pt-1'>
              <div className='relative flex-1'>
                <Search className='absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground' />
                <Input
                  value={menuSearch}
                  onChange={(e) => setMenuSearch(e.target.value)}
                  placeholder='Cari nama menu...'
                  className='h-8 pl-8 text-xs'
                />
              </div>

              <div className='flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0'>
                <Button
                  type='button'
                  size='sm'
                  variant={menuCatFilter === 'ALL' ? 'default' : 'outline'}
                  onClick={() => setMenuCatFilter('ALL')}
                  className='h-8 text-xs px-2.5'
                >
                  Semua
                </Button>
                {categories.map((c) => (
                  <Button
                    key={c.id}
                    type='button'
                    size='sm'
                    variant={menuCatFilter === c.id ? 'default' : 'outline'}
                    onClick={() => setMenuCatFilter(c.id)}
                    className='h-8 text-xs px-2.5 whitespace-nowrap'
                  >
                    {c.nama}
                  </Button>
                ))}
              </div>
            </div>

            {/* List Menu Item Grid */}
            <div className='max-h-56 overflow-y-auto rounded-lg border border-border bg-background divide-y divide-border'>
              {filteredMenuItems.length === 0 ? (
                <p className='p-4 text-center text-xs text-muted-foreground'>
                  Tidak ada menu yang sesuai pencarian.
                </p>
              ) : (
                filteredMenuItems.map((item) => {
                  const itemCatId = (item as unknown as { kategoriId?: number }).kategoriId ?? item.kategori_id
                  const itemCatNama = item.kategori_nama || categories.find((c) => c.id === itemCatId)?.nama || 'Menu'
                  const itemHarga = (item as unknown as { hargaJual?: number }).hargaJual ?? item.harga_jual ?? 0
                  const isCatBlocked = blockedCategoryIds.includes(itemCatId)
                  const isItemBlocked = blockedItemIds.includes(item.id)

                  return (
                    <div
                      key={item.id}
                      onClick={() => {
                        if (!isCatBlocked) {
                          handleToggleItem(item.id)
                        }
                      }}
                      className={`p-2.5 flex items-center justify-between text-xs transition-colors select-none ${
                        isCatBlocked
                          ? 'bg-amber-50/70 dark:bg-amber-950/20 opacity-80 cursor-not-allowed'
                          : isItemBlocked
                          ? 'bg-destructive/10 cursor-pointer'
                          : 'hover:bg-muted/40 cursor-pointer'
                      }`}
                    >
                      <div className='flex items-center gap-3 min-w-0 pointer-events-none'>
                        <Checkbox
                          checked={isItemBlocked || isCatBlocked}
                          disabled={isCatBlocked}
                          tabIndex={-1}
                          aria-hidden='true'
                        />
                        {item.foto_url && (
                          <img
                            src={item.foto_url}
                            alt={item.nama}
                            className='h-9 w-9 rounded-md object-cover shrink-0'
                          />
                        )}
                        <div className='min-w-0'>
                          <p className='font-semibold text-foreground flex items-center gap-2 truncate'>
                            {item.nama}
                            {isCatBlocked && (
                              <Badge
                                variant='outline'
                                className='rounded-full border px-2 py-0 text-[10px] font-medium shrink-0 text-amber-700 bg-amber-50 border-amber-200 dark:text-amber-300 dark:bg-amber-950/40 dark:border-amber-900/60'
                              >
                                Terblokir Kategori ({itemCatNama})
                              </Badge>
                            )}
                          </p>
                          <p className='text-[11px] text-muted-foreground tabular-nums'>
                            {itemCatNama} • {formatRupiah(itemHarga)}
                          </p>
                        </div>
                      </div>

                      <div className='shrink-0 ml-2 pointer-events-none'>
                        {isCatBlocked ? (
                          <Badge
                            variant='outline'
                            className='rounded-full border px-2 py-0 text-[10px] font-medium text-amber-700 bg-amber-50 border-amber-200 dark:text-amber-300 dark:bg-amber-950/40 dark:border-amber-900/60'
                          >
                            Kategori Blokir
                          </Badge>
                        ) : isItemBlocked ? (
                          <Badge
                            variant='outline'
                            className='rounded-full border px-2 py-0 text-[10px] font-medium text-rose-700 bg-rose-50 border-rose-200 dark:text-rose-300 dark:bg-rose-950/40 dark:border-rose-900/60'
                          >
                            Diblokir
                          </Badge>
                        ) : (
                          <span className='text-[11px] text-muted-foreground'>Diizinkan</span>
                        )}
                      </div>
                    </div>
                  )
                })
              )}
            </div>
          </div>

          <DialogFooter className='gap-2 pt-2 flex-col sm:flex-row justify-between'>
            <Button
              type='button'
              variant='ghost'
              size='sm'
              onClick={handleResetToDefault}
              className='text-xs text-muted-foreground gap-1.5'
            >
              <RotateCcw className='h-3.5 w-3.5' />
              Reset ke Bebas (Tanpa Batas)
            </Button>

            <div className='flex items-center gap-2 w-full sm:w-auto'>
              <Button
                type='button'
                variant='outline'
                onClick={onClose}
                disabled={isSubmitting}
              >
                Batal
              </Button>
              <Button
                type='submit'
                disabled={!isValidNominal || isSubmitting || isLoadingStatus}
                className='gap-1.5'
              >
                <Check className='h-4 w-4' />
                {isSubmitting ? 'Menyimpan...' : 'Simpan Pengaturan Kontrol'}
              </Button>
            </div>
          </DialogFooter>
        </form>
    </>
  )
}

class FormErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; error: Error | null }
> {
  constructor(props: { children: ReactNode }) {
    super(props)
    this.state = { hasError: false, error: null }
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error }
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    // eslint-disable-next-line no-console
    console.error('[LimitBlokirForm FormErrorBoundary caught]:', error, errorInfo)
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className='p-6 text-center space-y-3'>
          <p className='font-bold text-destructive text-sm'>
            Gagal memuat form pengaturan kontrol siswa.
          </p>
          <p className='text-xs text-muted-foreground font-mono bg-destructive/10 p-2.5 rounded'>
            {this.state.error?.message}
          </p>
          <Button
            size='sm'
            variant='outline'
            onClick={() => this.setState({ hasError: false, error: null })}
          >
            Coba Lagi
          </Button>
        </div>
      )
    }
    return this.props.children
  }
}

export function LimitBlokirForm({
  open,
  onOpenChange,
  student,
  onSaveSuccess,
}: LimitBlokirFormProps) {
  const [categories, setCategories] = useState<KategoriMock[]>([])
  const [menuList, setMenuList] = useState<MenuItemMock[]>([])

  useEffect(() => {
    let isMounted = true
    const loadCatalog = async () => {
      try {
        const [rawCategories, loadedMenus] = await Promise.all([
          katalogApi.getKategoriList().catch(() => []),
          katalogApi.getMenuList().catch(() => []),
        ])
        if (isMounted) {
          const loadedCategories: KategoriMock[] = rawCategories.map((c) => ({
            id: c.id,
            nama: c.nama,
            is_active: c.aktif !== false,
            jumlah_item: 0,
          }))
          setCategories(loadedCategories)

          const normalizedMenus: MenuItemMock[] = loadedMenus.map((m) => {
            const catId = m.kategoriId ?? 1
            const catMatch = loadedCategories.find((c) => c.id === catId)
            return {
              id: m.id,
              nama: m.nama,
              kategori_id: catId,
              kategori_nama: catMatch?.nama || 'Umum',
              harga_jual: m.hargaJual,
              stok: m.stokBerjalan,
              stok_minimum: m.stokMinimum,
              satuan: m.satuan || 'PCS',
              foto_url: m.fotoUrl || undefined,
              is_active: m.aktif,
              hpp: 0,
            }
          })
          setMenuList(normalizedMenus)
        }
      } catch {
        if (isMounted) {
          setCategories([])
          setMenuList([])
        }
      }
    }
    void loadCatalog()
    return () => {
      isMounted = false
    }
  }, [])

  if (!student) return null

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='sm:max-w-2xl max-h-[90vh] overflow-y-auto overflow-x-hidden p-6'>
        <FormErrorBoundary>
          <LimitBlokirFormContent
            key={student.siswa_id}
            student={student}
            categories={categories}
            menuList={menuList}
            onClose={() => onOpenChange(false)}
            onSaveSuccess={onSaveSuccess}
          />
        </FormErrorBoundary>
      </DialogContent>
    </Dialog>
  )
}
