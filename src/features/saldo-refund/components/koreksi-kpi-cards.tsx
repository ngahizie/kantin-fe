import { ArrowDownRight, ArrowUpRight, CheckCircle2, ClipboardList } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { formatRupiah } from '@/lib/formatters'

interface KoreksiKpiCardsProps {
  totalCatatan: number
  totalKoreksiKredit: number
  totalKoreksiDebit: number
  totalTransaksiTerkoreksi: number
}

export function KoreksiKpiCards({
  totalCatatan,
  totalKoreksiKredit,
  totalKoreksiDebit,
  totalTransaksiTerkoreksi,
}: KoreksiKpiCardsProps) {
  return (
    <div className='grid gap-4 sm:grid-cols-2 lg:grid-cols-4'>
      <Card>
        <CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2 gap-2'>
          <CardTitle className='text-sm font-medium text-muted-foreground min-w-0 truncate'>
            Total Catatan Penyesuaian
          </CardTitle>
          <div className='flex size-9 shrink-0 items-center justify-center rounded-lg border border-blue-200 bg-blue-50 text-blue-600 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-400'>
            <ClipboardList className='size-4' />
          </div>
        </CardHeader>
        <CardContent>
          <div className='text-2xl font-bold tracking-tight text-foreground tabular-nums'>
            {totalCatatan} Catatan
          </div>
          <p className='mt-1 text-xs text-muted-foreground'>
            Tercatat rapi dan aman di riwayat sistem
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2 gap-2'>
          <CardTitle className='text-sm font-medium text-muted-foreground min-w-0 truncate'>
            Penambahan Saldo
          </CardTitle>
          <div className='flex size-9 shrink-0 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-600 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-400'>
            <ArrowUpRight className='size-4' />
          </div>
        </CardHeader>
        <CardContent>
          <div className='text-2xl font-bold tracking-tight text-emerald-600 dark:text-emerald-400 tabular-nums'>
            {formatRupiah(totalKoreksiKredit)}
          </div>
          <p className='mt-1 text-xs text-muted-foreground'>
            Pengembalian saldo akibat salah potong kasir
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2 gap-2'>
          <CardTitle className='text-sm font-medium text-muted-foreground min-w-0 truncate'>
            Pengurangan Saldo
          </CardTitle>
          <div className='flex size-9 shrink-0 items-center justify-center rounded-lg border border-red-200 bg-red-50 text-red-600 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-400'>
            <ArrowDownRight className='size-4' />
          </div>
        </CardHeader>
        <CardContent>
          <div className='text-2xl font-bold tracking-tight text-destructive tabular-nums'>
            {formatRupiah(totalKoreksiDebit)}
          </div>
          <p className='mt-1 text-xs text-muted-foreground'>
            Koreksi kelebihan pengisian saldo TU
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2 gap-2'>
          <CardTitle className='text-sm font-medium text-muted-foreground min-w-0 truncate'>
            Transaksi Selesai Disesuaikan
          </CardTitle>
          <div className='flex size-9 shrink-0 items-center justify-center rounded-lg border border-purple-200 bg-purple-50 text-purple-600 dark:border-purple-900/60 dark:bg-purple-950/40 dark:text-purple-400'>
            <CheckCircle2 className='size-4' />
          </div>
        </CardHeader>
        <CardContent>
          <div className='text-2xl font-bold tracking-tight text-foreground tabular-nums'>
            {totalTransaksiTerkoreksi} Transaksi
          </div>
          <p className='mt-1 text-xs text-muted-foreground'>
            Dari transaksi kasir yang telah ditutup
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
