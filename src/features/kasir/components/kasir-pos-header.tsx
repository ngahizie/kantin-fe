import type { RefObject } from 'react'
import {
  AlertTriangle,
  Camera,
  Clock,
  History,
  Layers,
  Lock,
  Search,
  Wallet,
  X,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { KategoriItem } from '@/features/katalog/types'
import { formatTimeString } from '@/lib/formatters'

interface KasirPosHeaderProps {
  searchInputRef: RefObject<HTMLInputElement | null>
  searchQuery: string
  onSearchChange: (val: string) => void
  onBarcodeEnter: (code: string) => void
  isSessionClosed: boolean
  pendingTapsCount: number
  transactionsCount: number
  isPastClosingTime: boolean
  jamTutupOtomatis?: string | null
  activeMenuCount: number
  kategoris: KategoriItem[]
  kategoriCounts: Map<number, number>
  selectedKategoriId: number | null
  onSelectKategori: (id: number | null) => void
  onOpenCameraScanner: () => void
  onOpenPendingTapDialog: () => void
  onOpenCekSaldo: () => void
  onOpenHistoryModal: () => void
  onOpenCloseSessionModal: () => void
}

export function KasirPosHeader({
  searchInputRef,
  searchQuery,
  onSearchChange,
  onBarcodeEnter,
  isSessionClosed,
  pendingTapsCount,
  transactionsCount,
  isPastClosingTime,
  jamTutupOtomatis,
  activeMenuCount,
  kategoris,
  kategoriCounts,
  selectedKategoriId,
  onSelectKategori,
  onOpenCameraScanner,
  onOpenPendingTapDialog,
  onOpenCekSaldo,
  onOpenHistoryModal,
  onOpenCloseSessionModal,
}: KasirPosHeaderProps) {
  return (
    <div className='flex flex-col gap-2.5 border-b border-border bg-card p-3 sm:p-4'>
      <div className='flex items-center gap-2'>
        <div className='relative flex-1'>
          <Search className='absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground' />
          <Input
            ref={searchInputRef}
            data-barcode-scanner-input='true'
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && searchQuery.trim()) {
                e.preventDefault()
                onBarcodeEnter(searchQuery)
              }
            }}
            placeholder='Cari nama menu atau scan barcode...'
            className='h-9 pr-10 pl-9 text-sm'
          />
          {searchQuery && (
            <Button
              type='button'
              variant='ghost'
              size='icon'
              onClick={() => onSearchChange('')}
              className='absolute top-1/2 right-1.5 h-7 w-7 -translate-y-1/2 rounded-md text-muted-foreground hover:text-foreground'
            >
              <X className='h-3.5 w-3.5' />
            </Button>
          )}
        </div>

        <Button
          type='button'
          variant='outline'
          onClick={onOpenCameraScanner}
          disabled={isSessionClosed}
          data-testid='btn-kasir-scan-camera'
          className='h-9 gap-1.5 px-3 text-xs font-semibold'
          title='Scan barcode produk lewat kamera'
          aria-label='Scan barcode via kamera'
        >
          <Camera className='h-4 w-4 text-primary' />
          <span className='hidden lg:inline'>Scan Kamera</span>
        </Button>

        {pendingTapsCount > 0 && (
          <Button
            type='button'
            variant='outline'
            onClick={onOpenPendingTapDialog}
            className='h-9 gap-1.5 border-amber-500/40 bg-amber-500/10 px-3 text-xs font-semibold text-amber-800 hover:bg-amber-500/20 dark:text-amber-300'
            title='Lihat tap kartu yang menunggu konfirmasi'
          >
            <Clock className='h-4 w-4' />
            <span className='hidden sm:inline'>Menunggu</span>
            <Badge
              variant='secondary'
              className='ml-0.5 rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold tabular-nums text-amber-900 dark:text-amber-200'
            >
              {pendingTapsCount}
            </Badge>
          </Button>
        )}

        <Button
          type='button'
          variant='outline'
          onClick={onOpenCekSaldo}
          className='h-9 gap-1.5 px-3 text-xs font-semibold'
          title='Cek saldo siswa'
        >
          <Wallet className='h-4 w-4 text-primary' />
          <span className='hidden md:inline'>Cek Saldo</span>
        </Button>

        <Button
          type='button'
          variant='outline'
          onClick={onOpenHistoryModal}
          className='h-9 gap-1.5 px-3 text-xs font-semibold'
          title='Lihat riwayat transaksi sesi hari ini'
        >
          <History className='h-4 w-4 text-primary' />
          <span className='hidden sm:inline'>Riwayat Sesi</span>
          {transactionsCount > 0 && (
            <Badge
              variant='secondary'
              className='ml-0.5 rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-bold tabular-nums text-primary'
            >
              {transactionsCount}
            </Badge>
          )}
        </Button>

        <Button
          type='button'
          variant='outline'
          onClick={() => {
            if (!isSessionClosed) onOpenCloseSessionModal()
          }}
          disabled={isSessionClosed}
          className={`h-9 gap-1.5 px-3 text-xs font-semibold ${
            isSessionClosed
              ? 'cursor-not-allowed opacity-60'
              : 'border-destructive/30 bg-destructive/10 text-destructive hover:bg-destructive/15 hover:text-destructive'
          }`}
          title='Tutup sesi kasir harian'
        >
          <Lock className='h-4 w-4' />
          <span className='hidden md:inline'>
            {isSessionClosed ? 'Sesi Ditutup' : 'Tutup Kasir'}
          </span>
        </Button>
      </div>

      {isPastClosingTime && (
        <div className='flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-800 dark:text-amber-300'>
          <AlertTriangle className='h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400' />
          <span>
            <strong>Perhatian:</strong> Melewati jam operasional tutup (
            {formatTimeString(jamTutupOtomatis, '23:59')}).
          </span>
        </div>
      )}

      <div className='scrollbar-none flex items-center gap-1.5 overflow-x-auto pb-1'>
        <Button
          type='button'
          size='sm'
          variant={selectedKategoriId === null ? 'default' : 'outline'}
          onClick={() => onSelectKategori(null)}
          className='h-8 shrink-0 touch-manipulation rounded-full px-3.5 text-xs font-semibold'
        >
          <Layers className='mr-1.5 h-3.5 w-3.5' />
          Semua Menu
          <Badge
            variant='secondary'
            className={`ml-1.5 h-4 rounded-full px-1.5 text-[10px] font-semibold tabular-nums ${
              selectedKategoriId === null
                ? 'bg-primary-foreground/20 text-primary-foreground'
                : 'bg-muted text-muted-foreground'
            }`}
          >
            {activeMenuCount}
          </Badge>
        </Button>

        {kategoris.map((kat) => {
          const count = kategoriCounts.get(kat.id) || 0
          const isSelected = selectedKategoriId === kat.id

          return (
            <Button
              key={kat.id}
              type='button'
              size='sm'
              variant={isSelected ? 'default' : 'outline'}
              onClick={() => onSelectKategori(kat.id)}
              className='h-8 shrink-0 touch-manipulation rounded-full px-3.5 text-xs font-semibold'
            >
              {kat.nama}
              <Badge
                variant='secondary'
                className={`ml-1.5 h-4 rounded-full px-1.5 text-[10px] font-semibold tabular-nums ${
                  isSelected
                    ? 'bg-primary-foreground/20 text-primary-foreground'
                    : 'bg-muted text-muted-foreground'
                }`}
              >
                {count}
              </Badge>
            </Button>
          )
        })}
      </div>
    </div>
  )
}
