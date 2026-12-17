import { Banknote, ClipboardCheck, Scale, Wallet } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { formatRupiah } from '@/lib/formatters'

interface SetoranKasKpiCardsProps {
  totalPenerimaanSistem: number
  totalTransaksiTopup: number
  totalUangFisikDisetor: number
  totalSelisihFisik: number
  totalPetugasSelesai: number
  totalPetugasCount: number
}

export function SetoranKasKpiCards({
  totalPenerimaanSistem,
  totalTransaksiTopup,
  totalUangFisikDisetor,
  totalSelisihFisik,
  totalPetugasSelesai,
  totalPetugasCount,
}: SetoranKasKpiCardsProps) {
  return (
    <div className='grid gap-4 sm:grid-cols-2 lg:grid-cols-4'>
      <Card>
        <CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2 gap-2'>
          <CardTitle className='text-sm font-medium text-muted-foreground min-w-0 truncate'>
            Catatan Sistem (Penerimaan TU)
          </CardTitle>
          <div className='flex size-9 shrink-0 items-center justify-center rounded-lg border border-blue-200 bg-blue-50 text-blue-600 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-400'>
            <Wallet className='size-4' />
          </div>
        </CardHeader>
        <CardContent>
          <div className='text-2xl font-bold tracking-tight text-foreground tabular-nums'>
            {formatRupiah(totalPenerimaanSistem)}
          </div>
          <p className='mt-1 text-xs text-muted-foreground tabular-nums'>
            Dari {totalTransaksiTopup} transaksi isi saldo tunai
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2 gap-2'>
          <CardTitle className='text-sm font-medium text-muted-foreground min-w-0 truncate'>
            Total Uang Tunai Diterima
          </CardTitle>
          <div className='flex size-9 shrink-0 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-600 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-400'>
            <Banknote className='size-4' />
          </div>
        </CardHeader>
        <CardContent>
          <div className='text-2xl font-bold tracking-tight text-emerald-600 dark:text-emerald-400 tabular-nums'>
            {formatRupiah(totalUangFisikDisetor)}
          </div>
          <p className='mt-1 text-xs text-muted-foreground'>
            Uang tunai dihitung dan diterima Bendahara
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2 gap-2'>
          <CardTitle className='text-sm font-medium text-muted-foreground min-w-0 truncate'>
            Selisih Uang Kas
          </CardTitle>
          <div className='flex size-9 shrink-0 items-center justify-center rounded-lg border border-amber-200 bg-amber-50 text-amber-600 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-400'>
            <Scale className='size-4' />
          </div>
        </CardHeader>
        <CardContent>
          <div
            className={`text-2xl font-bold tracking-tight tabular-nums ${
              totalSelisihFisik === 0
                ? 'text-foreground'
                : totalSelisihFisik < 0
                  ? 'text-destructive'
                  : 'text-blue-600 dark:text-blue-400'
            }`}
          >
            {totalSelisihFisik > 0 ? '+' : ''}
            {formatRupiah(totalSelisihFisik)}
          </div>
          <p className='mt-1 text-xs text-muted-foreground'>
            {totalSelisihFisik === 0
              ? 'Jumlah uang pas / cocok'
              : totalSelisihFisik < 0
                ? 'Uang fisik kurang dari catatan'
                : 'Uang fisik lebih dari catatan'}
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2 gap-2'>
          <CardTitle className='text-sm font-medium text-muted-foreground min-w-0 truncate'>
            Status Penyerahan Kas
          </CardTitle>
          <div className='flex size-9 shrink-0 items-center justify-center rounded-lg border border-purple-200 bg-purple-50 text-purple-600 dark:border-purple-900/60 dark:bg-purple-950/40 dark:text-purple-400'>
            <ClipboardCheck className='size-4' />
          </div>
        </CardHeader>
        <CardContent>
          <div className='text-2xl font-bold tracking-tight text-foreground tabular-nums'>
            {totalPetugasSelesai} / {totalPetugasCount} Petugas
          </div>
          <p className='mt-1 text-xs text-muted-foreground tabular-nums'>
            {totalPetugasSelesai === totalPetugasCount && totalPetugasCount > 0
              ? 'Semua setoran hari ini telah diverifikasi'
              : `${totalPetugasCount - totalPetugasSelesai} setoran menunggu verifikasi`}
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
