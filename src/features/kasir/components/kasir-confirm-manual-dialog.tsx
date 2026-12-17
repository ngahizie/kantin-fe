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
import { formatRupiah } from '@/lib/formatters'

interface KasirConfirmManualDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  pendingCashAmount: number | null
  pendingScannedUid: string | null
  totalItemsCount: number
  totalHarga: number
  isProcessing: boolean
  onCancel: () => void
  onConfirm: () => void
}

export function KasirConfirmManualDialog({
  open,
  onOpenChange,
  pendingCashAmount,
  pendingScannedUid,
  totalItemsCount,
  totalHarga,
  isProcessing,
  onCancel,
  onConfirm,
}: KasirConfirmManualDialogProps) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Konfirmasi Pembayaran Kasir</AlertDialogTitle>
          <AlertDialogDescription>
            {pendingCashAmount !== null
              ? 'Mode konfirmasi manual aktif. Harap verifikasi kembali pembayaran tunai sebelum diproses.'
              : 'Mode konfirmasi manual aktif. Harap verifikasi kembali sebelum memproses transaksi tap kartu.'}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className='space-y-2 rounded-xl border border-border bg-muted/40 p-3.5 text-sm'>
          {pendingCashAmount !== null ? (
            <>
              <div className='flex justify-between'>
                <span className='text-muted-foreground'>Metode Bayar:</span>
                <span className='font-semibold text-emerald-600 dark:text-emerald-400'>
                  Tunai (Tamu / Tanpa Kartu)
                </span>
              </div>
              <div className='flex justify-between'>
                <span className='text-muted-foreground'>Total Item:</span>
                <span className='font-medium tabular-nums text-foreground'>
                  {totalItemsCount} item
                </span>
              </div>
              <div className='flex justify-between border-t border-border pt-2 text-base font-bold'>
                <span className='text-foreground'>Total Tagihan:</span>
                <span className='tabular-nums text-primary'>{formatRupiah(totalHarga)}</span>
              </div>
              <div className='flex justify-between'>
                <span className='text-muted-foreground'>Uang Diterima:</span>
                <span className='font-semibold tabular-nums text-foreground'>
                  {formatRupiah(pendingCashAmount)}
                </span>
              </div>
              <div className='flex justify-between'>
                <span className='text-muted-foreground'>Kembalian:</span>
                <span className='font-bold tabular-nums text-emerald-600 dark:text-emerald-400'>
                  {formatRupiah(Math.max(0, pendingCashAmount - totalHarga))}
                </span>
              </div>
            </>
          ) : (
            <>
              <div className='flex justify-between'>
                <span className='text-muted-foreground'>UID Kartu:</span>
                <span className='font-semibold tracking-wider text-foreground'>
                  {pendingScannedUid}
                </span>
              </div>
              <div className='flex justify-between'>
                <span className='text-muted-foreground'>Total Item:</span>
                <span className='font-medium tabular-nums text-foreground'>
                  {totalItemsCount} item
                </span>
              </div>
              <div className='flex justify-between border-t border-border pt-2 text-base font-bold'>
                <span className='text-foreground'>Total Tagihan:</span>
                <span className='tabular-nums text-primary'>{formatRupiah(totalHarga)}</span>
              </div>
            </>
          )}
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={onCancel}>Batalkan</AlertDialogCancel>
          <AlertDialogAction disabled={isProcessing} onClick={onConfirm}>
            Ya, Proses Transaksi
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
