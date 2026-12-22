import {
  Printer,
  CheckCircle2,
  Calendar,
  UserCheck,
  CreditCard,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { formatRupiah, formatDateTime } from '@/lib/formatters'
import { useAuthStore } from '@/stores/auth-store'
import {
  DEFAULT_SCHOOL_LOGO_PATH,
  getSchoolLogoPath,
} from '@/lib/school-logo'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'

export interface TopupSlipData {
  ref_no: string
  waktu: string
  petugas_nama: string
  nama_penyetor: string
  nominal: number
  saldo_awal: number
  saldo_baru: number
  siswa: {
    siswa_id: number
    nis: string
    nama: string
    kelas: string
    foto_url?: string
  }
}

interface PrintSlipModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  slipData: TopupSlipData | null
}

export function PrintSlipModal({
  open,
  onOpenChange,
  slipData,
}: PrintSlipModalProps) {
  const user = useAuthStore((s) => s.auth.user)
  const sekolahNama = user?.sekolahNama || 'KANTIN SKOOLIA'
  const logoSrc = getSchoolLogoPath(user?.sekolahId)

  if (!slipData) return null

  const formattedDate = formatDateTime(slipData.waktu)

  const handlePrint = () => {
    window.print()
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='max-w-md overflow-hidden p-0'>
        {/* CSS terisolasi untuk cetak thermal print 80mm & PDF */}
        <style>{`
          @media print {
            @page {
              size: 80mm auto;
              margin: 2mm;
            }
            html, body {
              background: #ffffff !important;
              color: #000000 !important;
              margin: 0 !important;
              padding: 0 !important;
              height: auto !important;
              min-height: 0 !important;
              overflow: visible !important;
            }
            /* Sembunyikan elemen latar belakang agar tidak memakan tinggi halaman */
            #root,
            [data-radix-overlay],
            .no-print {
              display: none !important;
            }
            /* Reset wrapper modal Radix agar tidak ter-transformasi di tengah layar */
            [data-radix-portal],
            [role="dialog"],
            [data-state="open"] {
              position: static !important;
              transform: none !important;
              top: auto !important;
              left: auto !important;
              margin: 0 auto !important;
              padding: 0 !important;
              width: 100% !important;
              max-width: none !important;
              height: auto !important;
              max-height: none !important;
              overflow: visible !important;
              background: transparent !important;
              box-shadow: none !important;
              border: none !important;
            }
            .no-print-bg {
              background: transparent !important;
              padding: 0 !important;
              margin: 0 !important;
              display: block !important;
            }
            /* Posisikan struk rapi di paling atas, tepat 1 lembar */
            .printable-slip {
              visibility: visible !important;
              position: relative !important;
              transform: none !important;
              top: auto !important;
              left: auto !important;
              margin: 0 auto !important;
              width: 100% !important;
              max-width: 76mm !important;
              padding: 4mm 2mm !important;
              font-family: 'Courier New', Courier, monospace !important;
              background: #ffffff !important;
              color: #000000 !important;
              box-shadow: none !important;
              border: none !important;
              page-break-inside: avoid !important;
              break-inside: avoid !important;
              box-sizing: border-box !important;
            }
            .printable-slip * {
              visibility: visible !important;
            }
            .printable-slip .print-dark-override {
              background: transparent !important;
              color: #000000 !important;
              border-color: #000000 !important;
            }
            .printable-slip .print-border-dashed {
              border-bottom: 1px dashed #000000 !important;
            }
            .printable-slip .print-border-double {
              border-bottom: 3px double #000000 !important;
            }
          }
        `}</style>

        {/* Modal Header */}
        <DialogHeader className='no-print border-b border-border bg-muted/30 px-6 py-4'>
          <div className='flex items-center gap-3'>
            <div className='flex size-9 shrink-0 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-600 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-400'>
              <CheckCircle2 className='h-5 w-5' />
            </div>
            <div className='text-left'>
              <DialogTitle className='text-base font-semibold text-foreground'>
                Pengisian Saldo Berhasil!
              </DialogTitle>
              <p className='mt-0.5 text-xs text-muted-foreground'>
                Saldo siswa telah ditambahkan ke sistem
              </p>
            </div>
          </div>
        </DialogHeader>

        {/* Outer Receipt Container (Screen & Print Wrapper) */}
        <div className='no-print-bg flex justify-center bg-muted/30 p-5'>
          {/* Authentic Printable Thermal Receipt Slip */}
          <div className='printable-slip w-full space-y-4 rounded-xl border border-border bg-white p-5 font-mono text-xs text-slate-900 shadow-xs'>
            {/* Header Nota */}
            <div className='print-border-dashed space-y-1.5 border-b border-dashed border-slate-300 pb-3 text-center'>
              <div className='flex items-center justify-center gap-2 text-sm font-bold tracking-tight text-slate-900 uppercase'>
                <img
                  src={logoSrc}
                  alt={sekolahNama}
                  className='h-5 w-5 object-contain'
                  onError={(e) => {
                    const img = e.currentTarget
                    if (!img.src.endsWith(DEFAULT_SCHOOL_LOGO_PATH)) {
                      img.src = DEFAULT_SCHOOL_LOGO_PATH
                    }
                  }}
                />
                <span>{sekolahNama}</span>
              </div>
              <p className='text-[10px] font-semibold tracking-wider text-slate-600 uppercase'>
                BUKTI PENERIMAAN SALDO SISWA
              </p>

              {/* Nomor Referensi Unik */}
              <div className='pt-1.5'>
                <span className='block font-sans text-[9px] text-slate-500 uppercase'>
                  Nomor Bukti Transaksi:
                </span>
                <span className='print-dark-override mt-0.5 inline-block rounded border-0 bg-slate-100 px-2.5 py-1 font-mono text-xs font-bold tracking-wide text-slate-900'>
                  {slipData.ref_no}
                </span>
              </div>
            </div>

            {/* Informasi Waktu & Petugas */}
            <div className='space-y-1.5 pt-1 text-[11px]'>
              <div className='print-dark-override flex items-center justify-between text-slate-700'>
                <span className='flex items-center gap-1 text-slate-500'>
                  <Calendar className='no-print h-3 w-3' /> Waktu Transaksi:
                </span>
                <span className='font-semibold text-slate-900'>
                  {formattedDate}
                </span>
              </div>
              <div className='print-dark-override flex items-start justify-between gap-2 text-slate-700'>
                <span className='flex shrink-0 items-center gap-1 text-slate-500'>
                  <UserCheck className='no-print h-3 w-3' /> Petugas Kasir TU:
                </span>
                <span className='min-w-0 break-words text-right font-medium text-slate-900'>
                  {slipData.petugas_nama}
                </span>
              </div>
              <div className='print-dark-override flex items-start justify-between gap-2 text-slate-700'>
                <span className='shrink-0 text-slate-500'>Nama Penyetor:</span>
                <span className='min-w-0 break-words text-right font-medium text-slate-900'>
                  {slipData.nama_penyetor}
                </span>
              </div>
            </div>

            <div className='print-border-dashed my-2 border-b border-dashed border-slate-300' />

            {/* Detail Siswa */}
            <div className='print-dark-override space-y-1 rounded border-0 bg-slate-50 p-2.5'>
              <div className='font-sans text-[9px] font-semibold text-slate-500 uppercase'>
                Identitas Pemilik Saldo:
              </div>
              <div className='flex items-start justify-between gap-2 text-xs font-bold text-slate-900'>
                <span className='shrink-0'>Siswa:</span>
                <span className='min-w-0 break-words text-right'>{slipData.siswa.nama}</span>
              </div>
              <div className='print-dark-override flex items-center justify-between text-[11px] text-slate-600'>
                <span>NIS / Kelas:</span>
                <span>
                  {slipData.siswa.nis} • {slipData.siswa.kelas}
                </span>
              </div>
            </div>

            <div className='print-border-dashed my-2 border-b border-dashed border-slate-300' />

            {/* Breakdown Nominal & Saldo */}
            <div className='space-y-2 pt-1'>
              <div className='print-dark-override flex items-center justify-between text-[11px] text-slate-600'>
                <span>Saldo Awal Siswa:</span>
                <span className='font-medium text-slate-800'>
                  {formatRupiah(slipData.saldo_awal)}
                </span>
              </div>
              <div className='print-dark-override flex items-center justify-between text-xs font-bold text-emerald-700'>
                <span>Nominal Setoran Tunai (+):</span>
                <span className='text-sm'>
                  {formatRupiah(slipData.nominal)}
                </span>
              </div>

              <div className='print-border-double flex items-center justify-between border-t-2 border-slate-900 pt-2 text-sm font-bold text-slate-900'>
                <span className='flex items-center gap-1'>
                  <CreditCard className='no-print h-3.5 w-3.5 text-emerald-600' />{' '}
                  SALDO BARU:
                </span>
                <span className='print-dark-override font-mono text-base text-emerald-700'>
                  {formatRupiah(slipData.saldo_baru)}
                </span>
              </div>
            </div>

            {/* Footer Slip & Barcode Simulation */}
            <div className='print-border-dashed space-y-2 border-t border-dashed border-slate-300 pt-3 text-center'>
              <div className='print-dark-override font-sans text-[10px] leading-tight text-slate-600'>
                Simpan lembar bukti ini sebagai tanda terima sah pembayaran tunai di TU Sekolah.
              </div>
              <div className='pt-1 font-mono text-[9px] font-bold tracking-widest text-slate-400 uppercase'>
                *** KANTIN SKOOLIA ***
              </div>
            </div>
          </div>
        </div>

        {/* Modal Footer (Hidden when printing) */}
        <DialogFooter className='no-print flex-row items-center justify-end gap-2 border-t border-border bg-card px-6 py-4'>
          <Button
            type='button'
            variant='outline'
            onClick={() => onOpenChange(false)}
          >
            Selesai
          </Button>
          <Button
            type='button'
            onClick={handlePrint}
            className='gap-2'
          >
            <Printer className='h-4 w-4' />
            Cetak Bukti Pembayaran
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
