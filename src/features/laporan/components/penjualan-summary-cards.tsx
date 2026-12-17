import { Banknote, ShoppingCart, TrendingUp, Wallet } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { formatNumber, formatRupiah } from '@/lib/formatters'
import { formatMargin } from '../laporan-utils'
import type { RingkasanPenjualan } from '../types'

interface PenjualanSummaryCardsProps {
  isAdmin: boolean
  ringkasan: RingkasanPenjualan | null
}

export function PenjualanSummaryCards({
  isAdmin,
  ringkasan,
}: PenjualanSummaryCardsProps) {
  const summaryPenjualanBruto = ringkasan?.penjualanBruto ?? 0
  const summaryPenjualanBersih = ringkasan?.penjualanBersih ?? 0
  const summaryJumlahRefund = ringkasan?.jumlahRefund ?? 0
  const summaryNilaiRefund = ringkasan?.nilaiRefund ?? 0
  const summaryTotalModal = ringkasan?.totalModal ?? 0
  const summaryLaba = ringkasan?.laba ?? 0
  const summaryMargin = ringkasan?.marginPersen ?? 0

  return (
    <div
      className={`grid grid-cols-1 gap-4 sm:grid-cols-2 ${
        isAdmin ? 'lg:grid-cols-2' : 'lg:grid-cols-4'
      }`}
    >
      <Card>
        <CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2 gap-2'>
          <CardTitle className='text-sm font-medium text-muted-foreground'>
            Total Penjualan Akhir
          </CardTitle>
          <div className='flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-400'>
            <Banknote className='h-4 w-4' />
          </div>
        </CardHeader>
        <CardContent>
          <div className='text-2xl font-bold tracking-tight tabular-nums text-foreground'>
            {ringkasan ? formatRupiah(summaryPenjualanBersih) : '...'}
          </div>
          <div className='text-xs text-muted-foreground mt-1 flex justify-between gap-2 tabular-nums'>
            <span>
              Sebelum Batal/Refund: {ringkasan ? formatRupiah(summaryPenjualanBruto) : '-'}
            </span>
            <span className='text-amber-600 dark:text-amber-400'>
              Refund: {ringkasan ? formatRupiah(summaryNilaiRefund) : '-'}
            </span>
          </div>
        </CardContent>
      </Card>

      {!isAdmin && (
        <>
          <Card>
            <CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2 gap-2'>
              <CardTitle className='text-sm font-medium text-muted-foreground'>
                Total Harga Modal
              </CardTitle>
              <div className='flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary'>
                <Wallet className='h-4 w-4' />
              </div>
            </CardHeader>
            <CardContent>
              <div className='text-2xl font-bold tracking-tight tabular-nums text-foreground'>
                {ringkasan ? formatRupiah(summaryTotalModal) : '...'}
              </div>
              <p className='text-xs text-muted-foreground mt-1'>Biaya modal menu terjual</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2 gap-2'>
              <CardTitle className='text-sm font-medium text-muted-foreground'>
                Keuntungan Penjualan
              </CardTitle>
              <div className='flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-500/10 text-blue-600 dark:bg-blue-500/20 dark:text-blue-400'>
                <TrendingUp className='h-4 w-4' />
              </div>
            </CardHeader>
            <CardContent>
              <div className='text-2xl font-bold tracking-tight tabular-nums text-blue-600 dark:text-blue-400'>
                {ringkasan ? formatRupiah(summaryLaba) : '...'}
              </div>
              <div className='mt-1 flex items-center gap-1.5'>
                <Badge
                  variant='outline'
                  className='rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 font-mono text-xs font-medium text-blue-700 tabular-nums dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-300'
                >
                  Persen Untung: {formatMargin(summaryMargin)}
                </Badge>
                <span className='text-[11px] text-muted-foreground'>dari penjualan akhir</span>
              </div>
            </CardContent>
          </Card>
        </>
      )}

      <Card>
        <CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2 gap-2'>
          <CardTitle className='text-sm font-medium text-muted-foreground'>
            Volume Transaksi
          </CardTitle>
          <div className='flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:bg-amber-500/20 dark:text-amber-400'>
            <ShoppingCart className='h-4 w-4' />
          </div>
        </CardHeader>
        <CardContent>
          <div className='text-2xl font-bold tracking-tight tabular-nums text-foreground'>
            {ringkasan ? `${formatNumber(ringkasan.jumlahTransaksi ?? 0)} Trx` : '...'}
          </div>
          <p className='text-xs text-muted-foreground mt-1 tabular-nums'>
            {summaryJumlahRefund} transaksi di-refund
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
