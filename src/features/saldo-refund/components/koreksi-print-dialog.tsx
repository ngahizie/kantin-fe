import { Printer } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { formatDateTime, formatRupiah, formatTableEnumLabel } from '@/lib/formatters'
import { formatSiswaInfoPlain } from '../koreksi-utils'
import type { MutasiKoreksiItem } from '../types'

interface KoreksiPrintDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  item: MutasiKoreksiItem | null
  schoolName?: string | null
  kepalaSekolah: string
  onPrint: () => void
}

export function KoreksiPrintDialog({
  open,
  onOpenChange,
  item,
  schoolName,
  kepalaSekolah,
  onPrint,
}: KoreksiPrintDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='sm:max-w-[550px] print:border-none print:p-0'>
        <DialogHeader>
          <DialogTitle className='flex items-center gap-2 text-base font-semibold'>
            <Printer className='h-4 w-4 text-primary' />
            Berita Acara Penyesuaian Saldo
          </DialogTitle>
          <DialogDescription className='text-xs'>
            Dokumen resmi Berita Acara penyesuaian/pembalik saldo catatan riwayat saldo
          </DialogDescription>
        </DialogHeader>

        {item && (
          <div
            id='print-koreksi-area'
            className='space-y-4 rounded-xl border border-border bg-card p-4 font-sans text-xs print:border-none'
          >
            <div className='space-y-1 border-b border-border pb-3 text-center'>
              <h3 className='text-sm font-bold tracking-wider text-foreground uppercase'>
                {schoolName || 'KANTIN SEKOLAH'}
              </h3>
              <p className='text-[11px] text-muted-foreground'>
                BAGIAN KEUANGAN & BENDAHARA SEKOLAH
              </p>
              <h4 className='pt-1 text-xs font-semibold tracking-wide text-amber-600 uppercase dark:text-amber-400'>
                BERITA ACARA PENYESUAIAN SALDO KANTIN
              </h4>
              <p className='font-mono text-[10px] text-muted-foreground'>
                Nomor Dokumen: {item.referensi_id}
              </p>
            </div>

            <div className='space-y-2'>
              <div className='flex justify-between'>
                <span className='text-muted-foreground'>Waktu Pencatatan:</span>
                <span className='font-semibold'>{formatDateTime(item.waktu)}</span>
              </div>
              <div className='flex justify-between'>
                <span className='text-muted-foreground'>Siswa Penerima Koreksi:</span>
                <span className='font-semibold'>
                  {item.siswa_nama}
                  {item.siswa_info ? ` — ${formatSiswaInfoPlain(item.siswa_info)}` : ''}
                </span>
              </div>
              <div className='flex justify-between'>
                <span className='text-muted-foreground'>Jenis Masalah:</span>
                <span className='font-semibold'>
                  {formatTableEnumLabel(item.jenis_koreksi)}
                </span>
              </div>
              {item.transaksi_terkait_id && (
                <div className='flex justify-between'>
                  <span className='text-muted-foreground'>Transaksi Kasir Terkait:</span>
                  <span className='font-mono font-semibold'>
                    {item.transaksi_terkait_id}
                    {item.sesi_kasir_id ? ` (Sesi #${item.sesi_kasir_id})` : ''}
                  </span>
                </div>
              )}
            </div>

            <div className='space-y-1.5 rounded-md border border-border bg-muted/30 p-3 font-mono tabular-nums'>
              <div className='flex justify-between'>
                <span>Jenis Perubahan:</span>
                <span className='font-bold uppercase'>
                  {item.arah === 'DEBIT' ? 'Pengurangan Saldo' : 'Penambahan Saldo'}
                </span>
              </div>
              <div className='flex justify-between'>
                <span>Nominal Koreksi:</span>
                <span className='font-bold text-primary'>{formatRupiah(item.nominal)}</span>
              </div>
              <div className='flex justify-between border-t border-border pt-1'>
                <span>Saldo Awal → Saldo Baru:</span>
                <span className='font-semibold'>
                  {formatRupiah(item.saldo_sebelum)} → {formatRupiah(item.saldo_setelah)}
                </span>
              </div>
            </div>

            <div className='space-y-1 rounded border border-border bg-muted/20 p-2.5'>
              <span className='block text-[10px] font-semibold text-muted-foreground'>
                Alasan Penyesuaian Wajib:
              </span>
              <p className='text-[11px] leading-relaxed text-foreground italic'>
                "{item.alasan}"
              </p>
            </div>

            <div className='grid grid-cols-2 gap-4 pt-6 text-center text-xs'>
              <div className='space-y-12'>
                <p className='text-muted-foreground'>Otorisator Bendahara,</p>
                <p className='font-semibold underline'>{item.bendahara_nama}</p>
              </div>
              <div className='space-y-12'>
                <p className='text-muted-foreground'>Mengetahui Kepala Sekolah,</p>
                <p className='font-semibold underline'>{kepalaSekolah}</p>
              </div>
            </div>
          </div>
        )}

        <div className='flex justify-end gap-2 pt-2'>
          <Button type='button' variant='outline' onClick={() => onOpenChange(false)}>
            Tutup
          </Button>
          <Button onClick={onPrint} className='gap-1.5'>
            <Printer className='h-4 w-4' />
            Cetak Dokumen
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
