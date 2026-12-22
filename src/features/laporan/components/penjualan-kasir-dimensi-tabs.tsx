import { AlertTriangle, Loader2, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { TabsContent } from '@/components/ui/tabs'
import { formatNumber, formatRupiah } from '@/lib/formatters'
import type { BarisPenjualanDimensi, BarisPenjualanKasir } from '../types'

interface PenjualanKasirTabProps {
  isLoading: boolean
  isKasirError: boolean
  isRetryingKasir: boolean
  filteredKasirs: BarisPenjualanKasir[]
  onRetryKasir: () => void
}

export function PenjualanKasirTab({
  isLoading,
  isKasirError,
  isRetryingKasir,
  filteredKasirs,
  onRetryKasir,
}: PenjualanKasirTabProps) {
  return (
    <TabsContent value='kasir' className='space-y-4'>
      {isKasirError && (
        <div className='flex flex-col gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-900 sm:flex-row sm:items-center sm:justify-between dark:border-amber-800/80 dark:bg-amber-950/40 dark:text-amber-200'>
          <div className='flex items-center gap-2.5'>
            <AlertTriangle className='h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400' />
            <div>
              <p className='text-xs font-semibold'>Data Penjualan Titik Kasir Belum Berhasil Dimuat</p>
              <p className='text-[11px] text-amber-700 dark:text-amber-300'>
                Sistem tidak dapat menghubungi server kasir. Angka transaksi yang ditampilkan mungkin tidak lengkap.
              </p>
            </div>
          </div>
          <Button
            type='button'
            variant='outline'
            size='sm'
            onClick={onRetryKasir}
            disabled={isRetryingKasir}
            className='h-8 shrink-0 gap-1.5 border-amber-300 bg-background text-xs font-medium text-amber-900 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-900/60 dark:text-amber-100 dark:hover:bg-amber-800/60'
          >
            {isRetryingKasir ? (
              <Loader2 className='h-3.5 w-3.5 animate-spin' />
            ) : (
              <RotateCcw className='h-3.5 w-3.5' />
            )}
            <span>Muat Ulang Kasir</span>
          </Button>
        </div>
      )}
      <Card className='p-0 gap-0 overflow-hidden'>
        <CardHeader className='border-b border-border bg-muted/30 px-6 py-4'>
          <CardTitle className='text-base font-bold'>
            Penjualan per Titik Kasir & Petugas
          </CardTitle>
          <CardDescription>
            Rekap transaksi masuk, pembatalan/refund, dan penjualan akhir per titik kasir.
          </CardDescription>
        </CardHeader>
        <CardContent className='p-0'>
          <Table>
            <TableHeader className='bg-muted/50'>
              <TableRow className='border-b border-border hover:bg-transparent'>
                <TableHead className='w-12 text-center text-xs font-semibold uppercase tracking-wider text-muted-foreground'>No.</TableHead>
                <TableHead className='text-xs font-semibold uppercase tracking-wider text-muted-foreground'>Titik Kasir</TableHead>
                <TableHead className='text-xs font-semibold uppercase tracking-wider text-muted-foreground'>Petugas Jaga</TableHead>
                <TableHead className='text-right text-xs font-semibold uppercase tracking-wider text-muted-foreground'>Jumlah Transaksi</TableHead>
                <TableHead className='text-right text-xs font-semibold uppercase tracking-wider text-muted-foreground'>Total Penjualan (Sebelum Refund)</TableHead>
                <TableHead className='text-right text-xs font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400'>Nilai Refund</TableHead>
                <TableHead className='text-right text-xs font-semibold uppercase tracking-wider text-primary'>Total Penjualan Akhir</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={7} className='h-32 text-center text-muted-foreground'>
                    <div className='flex items-center justify-center gap-2'>
                      <Loader2 className='h-4 w-4 animate-spin' />
                      <span>Memuat data penjualan per titik kasir...</span>
                    </div>
                  </TableCell>
                </TableRow>
              ) : filteredKasirs.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className='h-24 text-center text-muted-foreground'>
                    {isKasirError
                      ? 'Gagal memuat rincian data kasir dari server. Silakan klik Muat Ulang Kasir.'
                      : 'Tidak ada titik kasir yang cocok.'}
                  </TableCell>
                </TableRow>
              ) : (
                filteredKasirs.map((kasir, idx) => (
                  <TableRow key={kasir.titikKasirId ?? idx} className='border-b border-border last:border-b-0'>
                    <TableCell className='text-center text-xs text-muted-foreground font-mono tabular-nums'>
                      {idx + 1}
                    </TableCell>
                    <TableCell className='font-semibold text-sm'>
                      {kasir.namaTitikKasir || `Kasir #${kasir.titikKasirId}`}
                    </TableCell>
                    <TableCell className='text-xs text-muted-foreground'>
                      {kasir.petugas || '-'}
                    </TableCell>
                    <TableCell className='text-right font-mono font-bold tabular-nums'>
                      {formatNumber(kasir.jumlahTransaksi ?? 0)} trx
                    </TableCell>
                    <TableCell className='text-right font-mono text-sm tabular-nums'>
                      {formatRupiah(kasir.penjualanBruto ?? 0)}
                    </TableCell>
                    <TableCell className='text-right font-mono text-xs text-amber-600 dark:text-amber-400 tabular-nums'>
                      {formatRupiah(kasir.nilaiVoid ?? 0)}
                    </TableCell>
                    <TableCell className='text-right font-mono font-bold text-sm text-emerald-600 dark:text-emerald-400 tabular-nums'>
                      {formatRupiah(kasir.penjualanBersih ?? 0)}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
            {filteredKasirs.length > 0 && (
              <TableFooter className='bg-muted/50 font-bold border-t border-border'>
                <TableRow>
                  <TableCell colSpan={3} className='text-right text-xs uppercase tracking-wider text-muted-foreground'>
                    Total Penjualan Kasir:
                  </TableCell>
                  <TableCell className='text-right font-mono text-xs tabular-nums text-foreground'>
                    {formatNumber(filteredKasirs.reduce((acc, k) => acc + (k.jumlahTransaksi || 0), 0))} trx
                  </TableCell>
                  <TableCell className='text-right font-mono text-xs tabular-nums text-foreground'>
                    {formatRupiah(filteredKasirs.reduce((acc, k) => acc + (k.penjualanBruto || 0), 0))}
                  </TableCell>
                  <TableCell className='text-right font-mono text-xs text-amber-600 dark:text-amber-400 tabular-nums'>
                    {formatRupiah(filteredKasirs.reduce((acc, k) => acc + (k.nilaiVoid || 0), 0))}
                  </TableCell>
                  <TableCell className='text-right font-mono text-xs tabular-nums text-emerald-600 dark:text-emerald-400'>
                    {formatRupiah(filteredKasirs.reduce((acc, k) => acc + (k.penjualanBersih || 0), 0))}
                  </TableCell>
                </TableRow>
              </TableFooter>
            )}
          </Table>
        </CardContent>
      </Card>
    </TabsContent>
  )
}

interface PenjualanDimensiTabProps {
  tab: 'titik' | 'petugas'
  title: string
  description: string
  columnLabel: string
  prefix: string
  rows: BarisPenjualanDimensi[]
  isAdmin: boolean
  isLoading: boolean
}

export function PenjualanDimensiTab({
  tab,
  title,
  description,
  columnLabel,
  prefix,
  rows,
  isAdmin,
  isLoading,
}: PenjualanDimensiTabProps) {
  return (
    <TabsContent value={tab} className='space-y-4'>
      <Card className='p-0 gap-0 overflow-hidden'>
        <CardHeader className='border-b border-border bg-muted/30 px-6 py-4'>
          <CardTitle className='text-base font-bold'>{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent className='p-0'>
          <Table>
            <TableHeader className='bg-muted/50'>
              <TableRow className='border-b border-border hover:bg-transparent'>
                <TableHead className='w-12 text-center text-xs font-semibold uppercase tracking-wider text-muted-foreground'>No.</TableHead>
                <TableHead className='text-xs font-semibold uppercase tracking-wider text-muted-foreground'>{columnLabel}</TableHead>
                <TableHead className='text-right text-xs font-semibold uppercase tracking-wider text-muted-foreground'>Jumlah Transaksi</TableHead>
                <TableHead className='text-right text-xs font-semibold uppercase tracking-wider text-muted-foreground'>Total Penjualan</TableHead>
                {!isAdmin && (
                  <>
                    <TableHead className='text-right text-xs font-semibold uppercase tracking-wider text-muted-foreground'>Total Modal (HPP)</TableHead>
                    <TableHead className='text-right text-xs font-semibold uppercase tracking-wider text-primary'>Laba Kotor</TableHead>
                  </>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={isAdmin ? 4 : 6} className='h-32 text-center text-muted-foreground'>
                    <div className='flex items-center justify-center gap-2'>
                      <Loader2 className='h-4 w-4 animate-spin' />
                      <span>Memuat data {title.toLowerCase()}...</span>
                    </div>
                  </TableCell>
                </TableRow>
              ) : rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={isAdmin ? 4 : 6} className='h-24 text-center text-muted-foreground'>
                    Tidak ada data yang cocok.
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((row, idx) => (
                  <TableRow key={row.kunciId ?? idx} className='border-b border-border last:border-b-0'>
                    <TableCell className='text-center text-xs text-muted-foreground font-mono tabular-nums'>
                      {idx + 1}
                    </TableCell>
                    <TableCell className='font-semibold text-sm'>
                      {row.nama || `${prefix}${row.kunciId}`}
                    </TableCell>
                    <TableCell className='text-right font-mono font-bold tabular-nums'>
                      {formatNumber(row.jumlahTransaksi ?? 0)} trx
                    </TableCell>
                    <TableCell className='text-right font-mono text-sm tabular-nums text-emerald-600 dark:text-emerald-400'>
                      {formatRupiah(row.nilai ?? 0)}
                    </TableCell>
                    {!isAdmin && (
                      <>
                        <TableCell className='text-right font-mono text-xs tabular-nums text-muted-foreground'>
                          {row.hpp != null ? formatRupiah(row.hpp) : '-'}
                        </TableCell>
                        <TableCell className='text-right font-mono font-semibold text-sm tabular-nums text-primary'>
                          {row.labaKotor != null ? formatRupiah(row.labaKotor) : '-'}
                        </TableCell>
                      </>
                    )}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </TabsContent>
  )
}
