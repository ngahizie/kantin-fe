import { FileText, Printer } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { formatDateTime, formatRupiah } from '@/lib/formatters'
import { resolveRiwayatReceiptMeta } from '../riwayat-siswa-utils'
import {
  resolveTitikDanPetugas,
  type ProfilSiswaRiwayat,
  type RiwayatBelanjaSiswaItem,
} from '../types'

interface RiwayatSiswaReceiptDialogProps {
  trx: RiwayatBelanjaSiswaItem | null
  profil: ProfilSiswaRiwayat | null
  onClose: () => void
  onPrint: () => void
}

export function RiwayatSiswaReceiptDialog({
  trx,
  profil,
  onClose,
  onPrint,
}: RiwayatSiswaReceiptDialogProps) {
  return (
    <Dialog open={!!trx} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className='sm:max-w-md font-sans p-0 overflow-hidden gap-0'>
        <div className='p-5 space-y-4 bg-muted/30'>
          <DialogHeader className='no-print'>
            <div className='flex items-center gap-2'>
              <div className='p-1.5 rounded-lg bg-primary/10 text-primary'>
                <FileText className='h-4 w-4' />
              </div>
              <div>
                <DialogTitle className='font-bold text-sm text-foreground'>
                  Struk Transaksi Digital
                </DialogTitle>
                <DialogDescription className='text-[11px] text-muted-foreground'>
                  Bukti Transaksi Resmi Kasir Kantin
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          {trx &&
            profil &&
            (() => {
              const { titik, petugas } = resolveTitikDanPetugas(trx)
              const { receiptTitle, totalLabel } = resolveRiwayatReceiptMeta(trx)
              const totalSign = trx.arah === 'KREDIT' ? '+' : '−'

              return (
                <div className='printable-slip w-full rounded-xl border border-border bg-white p-5 font-mono text-xs text-slate-900 shadow-none print:border-none'>
                  <div className='space-y-1 border-b border-dashed border-slate-300 pb-3 text-center'>
                    <div className='flex items-center justify-center gap-2 text-sm font-bold tracking-tight text-slate-900 uppercase'>
                      <img
                        src='/logo.png'
                        alt='Logo Skoolia'
                        className='h-5 w-5 object-contain'
                      />
                      <span>KANTIN SKOOLIA</span>
                    </div>
                    <p className='text-[10px] font-semibold tracking-wider text-slate-500 uppercase'>
                      {receiptTitle}
                    </p>

                    <div className='pt-1.5'>
                      <span className='block font-sans text-[9px] text-slate-400 uppercase tracking-wide'>
                        No. Referensi Transaksi
                      </span>
                      <span className='mt-0.5 inline-block rounded border border-slate-200 bg-slate-100 px-2.5 py-0.5 font-mono text-xs font-bold tracking-wide text-slate-900'>
                        {trx.referensiId}
                      </span>
                    </div>
                  </div>

                  <div className='space-y-1.5 pt-2.5 text-[11px]'>
                    <div className='flex items-center justify-between text-slate-600'>
                      <span className='text-slate-400'>Waktu:</span>
                      <span className='font-semibold text-slate-900'>
                        {formatDateTime(trx.waktu)}
                      </span>
                    </div>
                    <div className='flex items-center justify-between text-slate-600'>
                      <span className='text-slate-400'>Lokasi / Titik:</span>
                      <span className='font-medium text-slate-800'>{titik}</span>
                    </div>
                    <div className='flex items-center justify-between text-slate-600'>
                      <span className='text-slate-400'>Petugas:</span>
                      <span className='font-medium text-slate-800'>{petugas}</span>
                    </div>
                  </div>

                  <div className='my-2.5 border-b border-dashed border-slate-300' />

                  <div className='space-y-1 rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs'>
                    <div className='font-sans text-[9px] font-semibold text-slate-400 uppercase tracking-wide'>
                      Identitas Siswa:
                    </div>
                    <div className='flex items-center justify-between font-bold text-slate-900'>
                      <span>{profil.nama}</span>
                      <span className='text-[11px] font-semibold text-slate-600 font-mono'>
                        NIS: {profil.nis}
                      </span>
                    </div>
                    <div className='flex items-center justify-between text-[11px] text-slate-500'>
                      <span>Kelas:</span>
                      <span className='font-medium text-slate-700'>{profil.kelas}</span>
                    </div>
                  </div>

                  <div className='my-2.5 border-b border-dashed border-slate-300' />

                  <div className='space-y-2 pt-0.5'>
                    <div className='font-sans text-[10px] font-bold text-slate-500 uppercase tracking-wider'>
                      {trx.items && trx.items.length > 0
                        ? 'Daftar Pesanan:'
                        : 'Rincian Transaksi:'}
                    </div>
                    <div className='space-y-1.5 text-xs'>
                      {trx.items && trx.items.length > 0 ? (
                        trx.items.map((it, idx) => (
                          <div key={idx} className='flex items-start justify-between'>
                            <div className='pr-2'>
                              <span className='font-semibold text-slate-900'>{it.qty}x</span>{' '}
                              <span className='text-slate-800'>{it.nama}</span>
                            </div>
                            <span className='shrink-0 font-semibold text-slate-900 font-mono'>
                              {formatRupiah(it.subtotal)}
                            </span>
                          </div>
                        ))
                      ) : (
                        <div className='text-slate-600 italic text-xs py-1'>
                          {trx.keterangan || 'Transaksi Kantin'}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className='mt-3 space-y-1.5 border-t-2 border-slate-900 pt-2.5'>
                    <div className='flex items-center justify-between text-xs font-bold text-slate-900'>
                      <span>{totalLabel}</span>
                      <span className='text-sm font-bold text-slate-900 font-mono'>
                        {totalSign} {formatRupiah(trx.nominal)}
                      </span>
                    </div>
                    <div className='flex items-center justify-between text-[11px] text-slate-600 pt-0.5'>
                      <span className='text-slate-500'>Sisa Saldo Kartu:</span>
                      <span className='font-semibold text-slate-800 font-mono'>
                        {formatRupiah(trx.saldoSetelah)}
                      </span>
                    </div>
                  </div>

                  <div className='mt-3.5 space-y-1 border-t border-dashed border-slate-300 pt-3 text-center'>
                    <p className='font-sans text-[10px] text-slate-500 leading-tight'>
                      Simpan bukti ini sebagai bukti transaksi resmi kantin sekolah.
                    </p>
                    <p className='font-mono text-[9px] font-bold tracking-widest text-slate-400 uppercase pt-0.5'>
                      *** KANTIN SKOOLIA ***
                    </p>
                  </div>
                </div>
              )
            })()}

          <div className='no-print flex justify-end gap-2 pt-1'>
            <Button variant='outline' size='sm' onClick={onClose}>
              Tutup
            </Button>
            <Button variant='default' size='sm' onClick={onPrint} className='gap-1.5'>
              <Printer className='h-4 w-4' />
              <span>Cetak Struk</span>
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
