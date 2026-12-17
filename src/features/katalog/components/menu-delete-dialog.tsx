import { AlertTriangle } from 'lucide-react'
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

interface MenuDeleteDialogProps {
  open: boolean
  targetName?: string
  isDeleting: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: () => void
}

export function MenuDeleteDialog({
  open,
  targetName,
  isDeleting,
  onOpenChange,
  onConfirm,
}: MenuDeleteDialogProps) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className='max-w-md'>
        <AlertDialogHeader>
          <div className='flex items-center gap-2.5'>
            <div className='flex size-10 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300'>
              <AlertTriangle className='size-5' />
            </div>
            <AlertDialogTitle className='text-lg font-bold'>Hapus Menu?</AlertDialogTitle>
          </div>
          <AlertDialogDescription className='space-y-2 pt-2 text-xs'>
            <p>
              Apakah Anda yakin ingin menghapus menu{' '}
              <strong className='text-foreground'>{targetName}</strong>?
            </p>
            <p className='text-xs text-muted-foreground'>
              Menu yang dihapus akan dihilangkan dari daftar katalog maupun layar kasir POS.
              Data riwayat transaksi dan mutasi stok yang sudah tercatat tetap tersimpan aman.
            </p>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className='gap-2 sm:gap-2.5 pt-2'>
          <AlertDialogCancel disabled={isDeleting}>
            Batal
          </AlertDialogCancel>
          <AlertDialogAction
            onClick={onConfirm}
            disabled={isDeleting}
            className='bg-destructive text-destructive-foreground hover:bg-destructive/90 font-semibold'
          >
            {isDeleting ? 'Menghapus...' : 'Ya, Hapus'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
