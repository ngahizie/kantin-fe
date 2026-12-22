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
import { printHtmlInHiddenIframe } from '@/lib/print-iframe'
import { escapeHtml } from '@/lib/utils'
import { useRoleStore } from '@/stores/use-role-store'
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

function buildSetoranBeritaAcaraHtml(
  setoran: SetoranKasItem,
  schoolName: string
): string {
  const bendaharaNama = setoran.bendahara_nama || 'Bendahara Sekolah'
  const uangFisikText =
    setoran.uang_fisik !== null && setoran.uang_fisik !== undefined
      ? formatRupiah(setoran.uang_fisik)
      : 'Belum Dikonfirmasi'
  const selisihText =
    setoran.selisih !== null && setoran.selisih !== undefined
      ? setoran.selisih === 0
        ? 'Rp 0 (Pas)'
        : `${setoran.selisih > 0 ? '+' : ''}${formatRupiah(setoran.selisih)}`
      : '-'
  const selisihClass =
    setoran.selisih !== null &&
    setoran.selisih !== undefined &&
    setoran.selisih < 0
      ? 'negative'
      : ''

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Berita Acara Setoran - ${escapeHtml(setoran.id)}</title>
  <style>
    @page { margin: 15mm; size: A4 portrait; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: Arial, Helvetica, sans-serif; font-size: 12px; color: #111; background: #fff; line-height: 1.5; }
    .container { max-width: 560px; margin: 0 auto; border: 1px solid #cbd5e1; border-radius: 8px; padding: 24px; }
    .header { text-align: center; border-bottom: 1px solid #cbd5e1; padding-bottom: 12px; margin-bottom: 16px; }
    .school { font-size: 15px; font-weight: bold; text-transform: uppercase; letter-spacing: 0.5px; }
    .subtitle { font-size: 11px; color: #475569; margin-top: 2px; }
    .title { font-size: 12px; font-weight: bold; margin-top: 8px; }
    .doc-id { font-family: monospace; font-size: 10px; color: #64748b; margin-top: 2px; }
    .section { margin-bottom: 14px; }
    .row { display: flex; justify-content: space-between; gap: 12px; margin-bottom: 4px; }
    .label { color: #475569; }
    .value { font-weight: 600; text-align: right; }
    .summary { background: #f8fafc; border-radius: 6px; padding: 12px; font-family: monospace; margin-bottom: 14px; }
    .summary-total { border-top: 1px solid #cbd5e1; padding-top: 6px; margin-top: 6px; font-weight: bold; }
    .negative { color: #b91c1c; }
    .note { background: #f8fafc; border-radius: 6px; padding: 8px 10px; margin-bottom: 16px; font-size: 11px; }
    .note-label { font-weight: bold; color: #475569; display: block; margin-bottom: 2px; }
    .signatures { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; text-align: center; padding-top: 20px; }
    .sig-line { margin-top: 48px; font-weight: bold; text-decoration: underline; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <img src="/logo.png" alt="Logo Skoolia" style="height: 28px; width: auto; margin-bottom: 6px;" />
      <div class="school">${escapeHtml(schoolName)}</div>
      <div class="subtitle">MODUL KANTIN CASHLESS &amp; LAYANAN KAS TU</div>
      <div class="title">BERITA ACARA PENYERAHAN KAS TOP-UP TUNAI</div>
      <div class="doc-id">No. Dokumen: ${escapeHtml(setoran.id)}</div>
    </div>

    <div class="section">
      <div class="row"><span class="label">Hari, Tanggal:</span><span class="value">${escapeHtml(setoran.tanggal)}</span></div>
      <div class="row"><span class="label">Petugas TU (Penyetor):</span><span class="value">${escapeHtml(setoran.petugas_nama)}</span></div>
      <div class="row"><span class="label">Penerima (Bendahara):</span><span class="value">${escapeHtml(bendaharaNama)}</span></div>
      <div class="row"><span class="label">Total Transaksi Top-up:</span><span class="value">${escapeHtml(setoran.total_transaksi)} Transaksi</span></div>
    </div>

    <div class="summary">
      <div class="row"><span>Total Sistem:</span><span><strong>${escapeHtml(formatRupiah(setoran.total_sistem))}</strong></span></div>
      <div class="row"><span>Total Uang Fisik Disetor:</span><span><strong>${escapeHtml(uangFisikText)}</strong></span></div>
      <div class="row summary-total"><span>Selisih Kas Fisik:</span><span class="${selisihClass}">${escapeHtml(selisihText)}</span></div>
    </div>

    ${
      setoran.catatan
        ? `<div class="note"><span class="note-label">Catatan Berita Acara:</span><p style="font-style: italic;">${escapeHtml(setoran.catatan)}</p></div>`
        : ''
    }

    <div class="signatures">
      <div>
        <div class="label">Petugas TU yang Menyerahkan,</div>
        <div class="sig-line">${escapeHtml(setoran.petugas_nama)}</div>
      </div>
      <div>
        <div class="label">Bendahara yang Menerima,</div>
        <div class="sig-line">${escapeHtml(bendaharaNama)}</div>
      </div>
    </div>
  </div>
</body>
</html>`
}

export function SetoranPrintDialog({
  open,
  onOpenChange,
  setoran,
}: SetoranPrintDialogProps) {
  const schoolName = useRoleStore((s) => s.schoolName) || 'Sekolah'

  const handlePrint = () => {
    if (!setoran) return
    printHtmlInHiddenIframe(
      buildSetoranBeritaAcaraHtml(setoran, schoolName),
      'berita-acara-setoran-iframe'
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='sm:max-w-[550px]'>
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
            className='space-y-4 rounded-xl border border-border bg-card p-6 font-sans text-xs'
          >
            <div className='space-y-1 border-b border-border pb-3 text-center'>
              <img
                src='/logo.png'
                alt='Logo Skoolia'
                className='mx-auto h-7 w-7 object-contain mb-1.5'
              />
              <h3 className='text-sm font-bold tracking-wider text-foreground uppercase'>
                {schoolName}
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
                  {setoran.bendahara_nama || 'Bendahara Sekolah'}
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
                  {setoran.bendahara_nama || 'Bendahara Sekolah'}
                </p>
              </div>
            </div>
          </div>
        )}

        <div className='flex justify-end gap-2 pt-2'>
          <Button variant='outline' onClick={() => onOpenChange(false)}>
            Tutup
          </Button>
          <Button onClick={handlePrint} className='gap-1.5'>
            <Printer className='h-4 w-4' />
            Cetak Dokumen
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
