import React, { useMemo, useRef, useState } from 'react'
import {
  Barcode,
  Camera,
  Loader2,
  Plus,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import { beepAudioEngine } from '@/hooks/use-beep-audio'
import { BarcodeCameraDialog } from '@/components/shared/barcode-camera-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { findMenuByBarcodeExact } from '@/features/katalog/menu-utils'
import type { MenuItem } from '@/features/katalog/types'
import { stokApi } from '../api/stok-api'
import { generateReferensiId } from '../stok-utils'
import { sanitizeStokErrorMessage } from '../stok-error'

type BatchMutasiMode = 'MASUK' | 'OPNAME' | 'RUSAK'

interface BatchMutasiItem {
  menuId: number
  nama: string
  kodeBarcode?: string | null
  satuan: string
  stokBerjalan: number
  qty: number
  qtyFisik: number
  hargaBeliPerUnit: number
  alasan: string
}

interface MutasiStokBatchModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  menus: MenuItem[]
  defaultMode?: BatchMutasiMode
  onSuccess?: () => void
}

const MODE_PREFIX: Record<BatchMutasiMode, 'BM' | 'OPN' | 'RSK'> = {
  MASUK: 'BM',
  OPNAME: 'OPN',
  RUSAK: 'RSK',
}

function getDefaultAlasan(mode: BatchMutasiMode): string {
  if (mode === 'OPNAME') return 'Penyesuaian stok opname'
  if (mode === 'RUSAK') return 'Barang rusak / kadaluarsa'
  return ''
}

export const MutasiStokBatchModal: React.FC<MutasiStokBatchModalProps> = ({
  open,
  onOpenChange,
  menus,
  defaultMode = 'MASUK',
  onSuccess,
}) => {
  const [mode, setMode] = useState<BatchMutasiMode>(defaultMode)
  const [referensiId, setReferensiId] = useState(() =>
    generateReferensiId(MODE_PREFIX[defaultMode])
  )
  const [scanQuery, setScanQuery] = useState('')
  const [manualMenuId, setManualMenuId] = useState<string>('')
  const [batchItems, setBatchItems] = useState<BatchMutasiItem[]>([])
  const [cameraOpen, setCameraOpen] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const submitLockRef = useRef(false)

  const scanInputRef = useRef<HTMLInputElement | null>(null)

  const activeMenus = useMemo(() => menus.filter((m) => m.aktif), [menus])

  const resetForm = (nextMode: BatchMutasiMode = defaultMode) => {
    setMode(nextMode)
    setReferensiId(generateReferensiId(MODE_PREFIX[nextMode]))
    setScanQuery('')
    setManualMenuId('')
    setBatchItems([])
  }

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setCameraOpen(false)
      resetForm(defaultMode)
    }
    onOpenChange(nextOpen)
  }

  const handleModeChange = (nextMode: BatchMutasiMode) => {
    setMode(nextMode)
    setReferensiId(generateReferensiId(MODE_PREFIX[nextMode]))
    setBatchItems((prev) =>
      prev.map((item) => ({
        ...item,
        alasan: item.alasan.trim() ? item.alasan : getDefaultAlasan(nextMode),
      }))
    )
  }

  const addMenuToBatchList = (menu: MenuItem) => {
    setBatchItems((prev) => {
      const existingIdx = prev.findIndex((it) => it.menuId === menu.id)
      if (existingIdx >= 0) {
        return prev.map((it, idx) =>
          idx !== existingIdx
            ? it
            : {
                ...it,
                qty: it.qty + 1,
                qtyFisik: mode === 'OPNAME' ? it.qtyFisik + 1 : it.qtyFisik,
              }
        )
      }
      return [
        ...prev,
        {
          menuId: menu.id,
          nama: menu.nama,
          kodeBarcode: menu.kodeBarcode ?? null,
          satuan: menu.satuan || 'PCS',
          stokBerjalan: Number(menu.stokBerjalan ?? 0),
          qty: 1,
          qtyFisik: 1,
          hargaBeliPerUnit: 0,
          alasan: getDefaultAlasan(mode),
        },
      ]
    })
  }

  const handleBarcodeLookup = (rawCode: string) => {
    const result = findMenuByBarcodeExact(menus, rawCode)
    if (result.status === 'empty') return

    if (result.status === 'found') {
      const alreadyExists = batchItems.some((it) => it.menuId === result.menu.id)
      addMenuToBatchList(result.menu)
      beepAudioEngine.playSuccess()
      toast.success(
        alreadyExists
          ? `${result.menu.nama} (+1 unit)`
          : `Ditambahkan: ${result.menu.nama}`
      )
      setScanQuery('')
      scanInputRef.current?.focus()
      return
    }

    beepAudioEngine.playError()
    if (result.status === 'inactive') {
      toast.error(`Menu "${result.menu.nama}" berstatus nonaktif dan tidak dapat dipilih.`)
    } else {
      toast.error(`Barcode "${result.code}" tidak ditemukan di daftar menu.`)
    }
    setScanQuery('')
    scanInputRef.current?.focus()
  }

  const handleManualAdd = () => {
    const idNum = Number(manualMenuId)
    if (!idNum) return
    const target = activeMenus.find((m) => m.id === idNum)
    if (!target) return
    addMenuToBatchList(target)
    beepAudioEngine.playSuccess()
    setManualMenuId('')
    scanInputRef.current?.focus()
  }

  const updateBatchItem = (
    menuId: number,
    patch: Partial<Pick<BatchMutasiItem, 'qty' | 'qtyFisik' | 'hargaBeliPerUnit' | 'alasan'>>
  ) => {
    setBatchItems((prev) =>
      prev.map((it) => (it.menuId === menuId ? { ...it, ...patch } : it))
    )
  }

  const removeBatchItem = (menuId: number) => {
    setBatchItems((prev) => prev.filter((it) => it.menuId !== menuId))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (submitLockRef.current || isSubmitting) return

    const cleanRef = referensiId.trim()
    if (!cleanRef) {
      toast.error('Nomor referensi/bukti wajib diisi.')
      return
    }
    if (batchItems.length === 0) {
      toast.error('Minimal harus ada 1 barang di daftar mutasi.')
      return
    }

    if (mode === 'MASUK') {
      const invalidQty = batchItems.find((it) => !Number.isInteger(it.qty) || it.qty < 1)
      if (invalidQty) {
        toast.error(`Qty masuk "${invalidQty.nama}" minimal 1 unit.`)
        return
      }
    } else {
      const invalidReason = batchItems.find((it) => it.alasan.trim().length < 3)
      if (invalidReason) {
        toast.error(`Alasan untuk "${invalidReason.nama}" minimal 3 karakter.`)
        return
      }
      if (mode === 'RUSAK') {
        const invalidRusak = batchItems.find((it) => !Number.isInteger(it.qty) || it.qty < 1)
        if (invalidRusak) {
          toast.error(`Jumlah barang rusak "${invalidRusak.nama}" minimal 1 unit bilangan bulat.`)
          return
        }
        const exceedRusak = batchItems.find((it) => it.qty > Math.max(0, it.stokBerjalan))
        if (exceedRusak) {
          toast.error(
            `Jumlah barang rusak "${exceedRusak.nama}" (${exceedRusak.qty}) melebihi stok berjalan (${Math.max(0, exceedRusak.stokBerjalan)}).`
          )
          return
        }
      } else {
        const invalidOpname = batchItems.find((it) => !Number.isInteger(it.qtyFisik) || it.qtyFisik < 0)
        if (invalidOpname) {
          toast.error(`Stok fisik "${invalidOpname.nama}" harus bilangan bulat minimal 0.`)
          return
        }
      }
    }

    submitLockRef.current = true
    setIsSubmitting(true)
    try {
      if (mode === 'MASUK') {
        await stokApi.catatBarangMasukBatch(
          batchItems.map((it) => ({
            menuId: it.menuId,
            qty: Math.round(it.qty),
            hargaBeliPerUnit: Math.max(0, Math.round(it.hargaBeliPerUnit || 0)),
          })),
          cleanRef
        )
        toast.success(`Berhasil mencatat barang masuk (${batchItems.length} item).`)
      } else {
        await stokApi.sesuaikanOpnameBatch({
          referensiId: cleanRef,
          items: batchItems.map((it) => ({
            menuId: it.menuId,
            qtyFisik:
              mode === 'RUSAK'
                ? Math.max(0, Math.round(it.stokBerjalan - it.qty))
                : Math.max(0, Math.round(it.qtyFisik)),
            alasan: it.alasan.trim(),
            rusak: mode === 'RUSAK',
          })),
        })
        toast.success(
          mode === 'RUSAK'
            ? `Berhasil mencatat barang rusak (${batchItems.length} item).`
            : `Berhasil menyimpan stok opname (${batchItems.length} item).`
        )
      }
      onSuccess?.()
      handleOpenChange(false)
    } catch (err: unknown) {
      const axiosErr = err as {
        response?: { data?: { message?: string } }
        message?: string
        succeededMenuIds?: number[]
      }
      const rawMsg = axiosErr.response?.data?.message || axiosErr.message || ''
      const cleanErrMsg = sanitizeStokErrorMessage(rawMsg, 'Gagal menyimpan mutasi stok batch')
      const succeededIds = Array.isArray(axiosErr.succeededMenuIds)
        ? new Set(axiosErr.succeededMenuIds)
        : null
      if (succeededIds && succeededIds.size > 0) {
        setBatchItems((prev) => prev.filter((it) => !succeededIds.has(it.menuId)))
        setReferensiId((prev) => {
          const match = prev.match(/^(.*)-R(\d+)$/)
          if (match) {
            return `${match[1]}-R${Number(match[2]) + 1}`
          }
          return `${prev}-R2`
        })
        onSuccess?.()
        toast.warning(
          `${succeededIds.size} item sudah tersimpan dan dikeluarkan dari daftar; sisa item gagal: ${cleanErrMsg}`
        )
      } else {
        toast.error(cleanErrMsg)
      }
    } finally {
      submitLockRef.current = false
      setIsSubmitting(false)
    }
  }

  return (
    <>
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent className='max-h-[90dvh] overflow-x-hidden overflow-y-auto overscroll-contain sm:max-w-3xl'>
          <DialogHeader className='min-w-0'>
            <DialogTitle className='flex items-center gap-2'>
              <Barcode className='size-5 shrink-0 text-primary' />
              <span>Mutasi Stok Batch (Scan Barcode)</span>
            </DialogTitle>
            <DialogDescription>
              Scan barcode kemasan lewat USB scanner atau kamera untuk menambah item langsung ke daftar mutasi stok.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className='min-w-0 space-y-4'>
            {/* Pilihan Mode Mutasi & Nomor Referensi */}
            <div className='grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2'>
              <div className='space-y-1.5'>
                <Label className='text-xs font-semibold'>Jenis Mutasi</Label>
                <div className='grid grid-cols-3 gap-1.5'>
                  <button
                    type='button'
                    onClick={() => handleModeChange('MASUK')}
                    className={`h-9 rounded-md border px-2 text-xs font-medium transition-colors ${
                      mode === 'MASUK'
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : 'border-border bg-background text-muted-foreground hover:bg-muted'
                    }`}
                  >
                    Barang Masuk
                  </button>
                  <button
                    type='button'
                    onClick={() => handleModeChange('OPNAME')}
                    className={`h-9 rounded-md border px-2 text-xs font-medium transition-colors ${
                      mode === 'OPNAME'
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border bg-background text-muted-foreground hover:bg-muted'
                    }`}
                  >
                    Stok Opname
                  </button>
                  <button
                    type='button'
                    onClick={() => handleModeChange('RUSAK')}
                    className={`h-9 rounded-md border px-2 text-xs font-medium transition-colors ${
                      mode === 'RUSAK'
                        ? 'border-rose-600 bg-rose-600 text-white'
                        : 'border-border bg-background text-muted-foreground hover:bg-muted'
                    }`}
                  >
                    Barang Rusak
                  </button>
                </div>
              </div>

              <div className='space-y-1.5'>
                <Label htmlFor='batch-referensi-id' className='text-xs font-semibold'>
                  Nomor Referensi / Bukti <span className='text-destructive'>*</span>
                </Label>
                <Input
                  id='batch-referensi-id'
                  value={referensiId}
                  onChange={(e) => setReferensiId(e.target.value)}
                  placeholder='Contoh: BM-20261130-001'
                  disabled={isSubmitting}
                  className='h-9 font-mono text-xs'
                />
              </div>
            </div>

            {/* Area Scan Barcode & Tambah Manual */}
            <div className='min-w-0 space-y-2.5 rounded-lg border border-border bg-muted/30 p-3'>
              <div className='flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center'>
                <div className='relative min-w-0 flex-1'>
                  <Barcode className='pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground' />
                  <Input
                    ref={scanInputRef}
                    autoFocus
                    data-barcode-scanner-input='true'
                    data-testid='input-batch-barcode-scan'
                    value={scanQuery}
                    onChange={(e) => setScanQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        if (scanQuery.trim()) {
                          handleBarcodeLookup(scanQuery)
                        }
                      }
                    }}
                    placeholder='Scan barcode atau ketik kode lalu tekan Enter...'
                    disabled={isSubmitting}
                    className='h-9 bg-background pl-9 text-sm'
                  />
                </div>
                <Button
                  type='button'
                  variant='outline'
                  onClick={() => setCameraOpen(true)}
                  disabled={isSubmitting}
                  data-testid='btn-batch-scan-camera'
                  className='h-9 shrink-0 gap-1.5 text-xs font-semibold'
                >
                  <Camera className='size-4 text-primary' />
                  <span>Scan Kamera</span>
                </Button>
              </div>

              {/* Pilihan Manual Cadangan */}
              <div className='flex min-w-0 items-center gap-2'>
                <Select
                  value={manualMenuId}
                  onValueChange={setManualMenuId}
                  disabled={isSubmitting}
                >
                  <SelectTrigger
                    className='h-8 min-w-0 flex-1 bg-background text-xs [&_[data-slot=select-value]]:truncate'
                    aria-label='Pilih Menu Manual'
                  >
                    <SelectValue placeholder='Atau pilih menu manual tanpa barcode...' />
                  </SelectTrigger>
                  <SelectContent className='max-h-[180px]'>
                    {activeMenus.map((m) => (
                      <SelectItem key={m.id} value={String(m.id)}>
                        {m.nama} (Stok: {m.stokBerjalan})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  type='button'
                  size='sm'
                  variant='secondary'
                  onClick={handleManualAdd}
                  disabled={!manualMenuId || isSubmitting}
                  className='h-8 shrink-0 gap-1 text-xs'
                >
                  <Plus className='size-3.5' />
                  <span>Tambah</span>
                </Button>
              </div>
            </div>

            {/* Tabel Daftar Barang Batch */}
            <div
              role='region'
              aria-label='Daftar barang mutasi stok'
              className='w-full min-w-0 overflow-hidden rounded-lg border border-border'
            >
              <Table>
                <TableHeader>
                  <TableRow className='bg-muted/50'>
                    <TableHead className='min-w-[140px] whitespace-normal text-xs font-semibold'>
                      Produk
                    </TableHead>
                    <TableHead className='w-20 whitespace-normal text-center text-xs font-semibold leading-tight'>
                      Stok Saat Ini
                    </TableHead>
                    <TableHead className='w-24 text-center text-xs font-semibold'>
                      {mode === 'OPNAME' ? 'Qty Fisik' : 'Qty'}
                    </TableHead>
                    {mode === 'MASUK' ? (
                      <TableHead className='w-32 whitespace-normal text-center text-xs font-semibold leading-tight'>
                        Harga Beli / Unit (Rp)
                      </TableHead>
                    ) : (
                      <TableHead className='min-w-[150px] text-xs font-semibold'>
                        Alasan <span className='text-destructive'>*</span>
                      </TableHead>
                    )}
                    <TableHead className='w-12 text-center text-xs font-semibold'>Hapus</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {batchItems.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={5}
                        className='h-24 whitespace-normal text-center text-xs text-muted-foreground'
                      >
                        Belum ada barang di daftar. Scan barcode produk atau pilih menu secara manual di atas.
                      </TableCell>
                    </TableRow>
                  ) : (
                    batchItems.map((item) => (
                      <TableRow key={item.menuId}>
                        <TableCell className='whitespace-normal'>
                          <div className='flex min-w-0 flex-col'>
                            <span className='text-xs font-semibold break-words text-foreground'>
                              {item.nama}
                            </span>
                            <div className='mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground'>
                              <Badge variant='outline' className='px-1.5 py-0 text-[10px]'>
                                {item.satuan}
                              </Badge>
                              {item.kodeBarcode && (
                                <span className='font-mono'>{item.kodeBarcode}</span>
                              )}
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className='text-center font-mono text-xs tabular-nums'>
                          {item.stokBerjalan}
                        </TableCell>
                        <TableCell>
                          {mode === 'OPNAME' ? (
                            <Input
                              type='number'
                              min={0}
                              aria-label={`Qty fisik ${item.nama}`}
                              value={item.qtyFisik}
                              onChange={(e) =>
                                updateBatchItem(item.menuId, {
                                  qtyFisik: Math.max(0, parseInt(e.target.value, 10) || 0),
                                })
                              }
                              className='h-8 text-center font-mono text-xs tabular-nums'
                            />
                          ) : (
                            <Input
                              type='number'
                              min={1}
                              aria-label={`Qty ${item.nama}`}
                              value={item.qty}
                              onChange={(e) =>
                                updateBatchItem(item.menuId, {
                                  qty: Math.max(1, parseInt(e.target.value, 10) || 1),
                                })
                              }
                              className='h-8 text-center font-mono text-xs tabular-nums'
                            />
                          )}
                        </TableCell>
                        {mode === 'MASUK' ? (
                          <TableCell>
                            <Input
                              type='number'
                              min={0}
                              aria-label={`Harga beli ${item.nama}`}
                              value={item.hargaBeliPerUnit}
                              onChange={(e) =>
                                updateBatchItem(item.menuId, {
                                  hargaBeliPerUnit: Math.max(
                                    0,
                                    parseInt(e.target.value, 10) || 0
                                  ),
                                })
                              }
                              className='h-8 text-right font-mono text-xs tabular-nums'
                            />
                          </TableCell>
                        ) : (
                          <TableCell>
                            <Input
                              aria-label={`Alasan ${item.nama}`}
                              value={item.alasan}
                              onChange={(e) =>
                                updateBatchItem(item.menuId, { alasan: e.target.value })
                              }
                              placeholder='Wajib min. 3 karakter'
                              className='h-8 text-xs'
                            />
                          </TableCell>
                        )}
                        <TableCell className='text-center'>
                          <Button
                            type='button'
                            variant='ghost'
                            size='icon'
                            onClick={() => removeBatchItem(item.menuId)}
                            aria-label={`Hapus ${item.nama}`}
                            className='size-7 text-destructive hover:text-destructive'
                          >
                            <Trash2 className='size-3.5' />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>

            <DialogFooter className='min-w-0 gap-2 sm:justify-between'>
              <span className='self-center text-xs text-muted-foreground tabular-nums'>
                Total item: <strong>{batchItems.length}</strong> menu
              </span>
              <div className='flex flex-wrap items-center justify-end gap-2'>
                <Button
                  type='button'
                  variant='outline'
                  onClick={() => handleOpenChange(false)}
                  disabled={isSubmitting}
                >
                  Batal
                </Button>
                <Button
                  type='submit'
                  disabled={batchItems.length === 0 || isSubmitting}
                  data-testid='btn-batch-submit'
                >
                  {isSubmitting && <Loader2 className='mr-1.5 size-4 animate-spin' />}
                  Simpan Mutasi ({batchItems.length})
                </Button>
              </div>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <BarcodeCameraDialog
        open={cameraOpen}
        onOpenChange={setCameraOpen}
        onDetected={handleBarcodeLookup}
        continuous
        title='Scan Barcode Barang via Kamera'
        description='Arahkan kamera ke barcode produk untuk memasukkannya ke daftar mutasi stok.'
      />
    </>
  )
}
