import { Printer } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { formatRupiah, formatTime } from '@/lib/formatters'
import { getStoredTopupTransactions } from '../saldo-storage'
import type { SetoranKasItem, TransaksiTopupDetail } from '../types'

interface SetoranDetailDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  setoran: SetoranKasItem | null
}

export function SetoranDetailDialog({
  open,
  onOpenChange,
  setoran,
}: SetoranDetailDialogProps) {
  const displayRincian =
    setoran?.rincian_transaksi && setoran.rincian_transaksi.length > 0
      ? setoran.rincian_transaksi
      : setoran
        ? getStoredTopupTransactions(setoran.tanggal, setoran.petugas_id)
        : []

  const totalDisplay =
    displayRincian.reduce((acc, t) => acc + (t.nominal || 0), 0) ||
    setoran?.total_sistem ||
    0

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='max-h-[85vh] overflow-y-auto sm:max-w-[700px]'>
        <DialogHeader>
          <DialogTitle className='text-base font-semibold'>
            Rincian Transaksi Top-up Petugas: {setoran?.petugas_nama}
          </DialogTitle>
          <DialogDescription className='text-xs'>
            Daftar seluruh top-up tunai yang dilayani pada tanggal {setoran?.tanggal} (Total:{' '}
            {formatRupiah(totalDisplay)})
          </DialogDescription>
        </DialogHeader>

        <div className='space-y-4 py-2'>
          <div className='overflow-x-auto rounded-lg border border-border'>
            <Table>
              <TableHeader className='bg-muted/50'>
                <TableRow className='border-b border-border hover:bg-transparent'>
                  <TableHead className='w-12 text-center text-xs font-semibold uppercase tracking-wider text-muted-foreground'>
                    No.
                  </TableHead>
                  <TableHead className='text-xs font-semibold uppercase tracking-wider text-muted-foreground'>
                    Waktu & No. Ref
                  </TableHead>
                  <TableHead className='text-xs font-semibold uppercase tracking-wider text-muted-foreground'>
                    Subjek / Penerima
                  </TableHead>
                  <TableHead className='text-xs font-semibold uppercase tracking-wider text-muted-foreground'>
                    Penyetor
                  </TableHead>
                  <TableHead className='text-right text-xs font-semibold uppercase tracking-wider text-muted-foreground'>
                    Nominal
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {displayRincian.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className='h-24 text-center text-xs text-muted-foreground'>
                      Rincian detail transaksi top-up tersimpan di sistem riwayat mutasi kasir/TU.
                    </TableCell>
                  </TableRow>
                ) : (
                  displayRincian.map((tx: TransaksiTopupDetail, idx: number) => (
                    <TableRow key={tx.id} className='border-b border-border last:border-b-0'>
                      <TableCell className='text-center font-mono text-xs text-muted-foreground tabular-nums'>
                        {idx + 1}
                      </TableCell>
                      <TableCell className='text-xs tabular-nums'>
                        <div className='font-mono font-medium'>{formatTime(tx.waktu)}</div>
                        <div className='font-mono text-[11px] text-muted-foreground'>
                          {tx.referensi_id}
                        </div>
                      </TableCell>
                      <TableCell className='text-xs'>
                        <div className='font-medium text-foreground'>{tx.siswa_nama}</div>
                        <div className='text-[11px] text-muted-foreground'>{tx.siswa_info}</div>
                      </TableCell>
                      <TableCell className='text-xs text-muted-foreground'>{tx.penyetor}</TableCell>
                      <TableCell className='text-right font-mono text-xs font-semibold text-primary tabular-nums'>
                        {formatRupiah(tx.nominal)}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

interface SetoranPrintDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  setoran: SetoranKasItem | null
}

export function SetoranPrintDialog({
  open,
  onOpenChange,
  setoran,
}: SetoranPrintDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='sm:max-w-[550px] print:border-none print:p-0'>
        <DialogHeader>
          <DialogTitle className='text-base font-semibold'>
            Berita Acara Serah Terima Kas TU
          </DialogTitle>
          <DialogDescription className='text-xs'>
            Dokumen fisik serah terima uang kas tunai harian petugas TU ke Bendahara Sekolah
          </DialogDescription>
        </DialogHeader>

        {setoran && (
          <div
            id='print-area'
            className='space-y-4 rounded-xl border border-border bg-card p-6 font-sans text-xs print:border-none'
          >
            <div className='space-y-1 border-b border-border pb-3 text-center'>
              <img
                src='/logo.png'
                alt='Logo Skoolia'
                className='mx-auto h-7 w-7 object-contain mb-1.5'
              />
              <h3 className='text-sm font-bold tracking-wider text-foreground uppercase'>
                SMA NEGERI 1 SKOOLIA
              </h3>
              <p className='text-[11px] text-muted-foreground'>
                MODUL KANTIN CASHLESS & LAYANAN KAS TU
              </p>
              <h4 className='pt-1 text-xs font-semibold text-primary'>
                BERITA ACARA PENYERAHAN KAS TOP-UP TUNAI
              </h4>
              <p className='font-mono text-[10px] text-muted-foreground'>
                No. Dokumen: {setoran.id}
              </p>
            </div>

            <div className='space-y-2'>
              <div className='flex justify-between'>
                <span className='text-muted-foreground'>Hari, Tanggal:</span>
                <span className='font-semibold'>{setoran.tanggal}</span>
              </div>
              <div className='flex justify-between'>
                <span className='text-muted-foreground'>Petugas TU (Penyetor):</span>
                <span className='font-semibold'>{setoran.petugas_nama}</span>
              </div>
              <div className='flex justify-between'>
                <span className='text-muted-foreground'>Penerima (Bendahara):</span>
                <span className='font-semibold'>
                  {setoran.bendahara_nama || 'Siti Rahma (Bendahara)'}
                </span>
              </div>
              <div className='flex justify-between'>
                <span className='text-muted-foreground'>Total Transaksi Top-up:</span>
                <span>{setoran.total_transaksi} Transaksi</span>
              </div>
            </div>

            <div className='space-y-1.5 rounded-md bg-muted/40 p-3 font-mono'>
              <div className='flex justify-between'>
                <span>Total Sistem:</span>
                <span className='font-bold'>{formatRupiah(setoran.total_sistem)}</span>
              </div>
              <div className='flex justify-between'>
                <span>Total Uang Fisik Disetor:</span>
                <span className='font-bold text-emerald-700 dark:text-emerald-400'>
                  {setoran.uang_fisik !== null && setoran.uang_fisik !== undefined
                    ? formatRupiah(setoran.uang_fisik)
                    : 'Belum Dikonfirmasi'}
                </span>
              </div>
              <div className='flex justify-between border-t pt-1 font-semibold'>
                <span>Selisih Kas Fisik:</span>
                <span
                  className={
                    setoran.selisih !== null &&
                    setoran.selisih !== undefined &&
                    setoran.selisih < 0
                      ? 'text-destructive'
                      : ''
                  }
                >
                  {setoran.selisih !== null && setoran.selisih !== undefined
                    ? setoran.selisih === 0
                      ? 'Rp 0 (Pas)'
                      : `${setoran.selisih > 0 ? '+' : ''}${formatRupiah(setoran.selisih)}`
                    : '-'}
                </span>
              </div>
            </div>

            {setoran.catatan && (
              <div className='rounded bg-muted/20 p-2'>
                <span className='block text-[10px] font-semibold text-muted-foreground'>
                  Catatan Berita Acara:
                </span>
                <p className='text-[11px] italic'>{setoran.catatan}</p>
              </div>
            )}

            <div className='grid grid-cols-2 gap-4 pt-6 text-center text-xs'>
              <div className='space-y-12'>
                <p className='text-muted-foreground'>Petugas TU yang Menyerahkan,</p>
                <p className='font-semibold underline'>{setoran.petugas_nama}</p>
              </div>
              <div className='space-y-12'>
                <p className='text-muted-foreground'>Bendahara yang Menerima,</p>
                <p className='font-semibold underline'>
                  {setoran.bendahara_nama || 'Siti Rahma (Bendahara)'}
                </p>
              </div>
            </div>
          </div>
        )}

        <div className='flex justify-end gap-2 pt-2'>
          <Button variant='outline' onClick={() => onOpenChange(false)}>
            Tutup
          </Button>
          <Button onClick={() => window.print()} className='gap-1.5'>
            <Printer className='h-4 w-4' />
            Cetak Dokumen
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
