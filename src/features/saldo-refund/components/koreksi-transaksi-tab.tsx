import { AlertCircle, Loader2, ReceiptText, RotateCcw } from 'lucide-react'
import { TableToolbar } from '@/components/data-table'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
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
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { TabsContent } from '@/components/ui/tabs'
import { formatDateTime, formatRupiah } from '@/lib/formatters'
import { formatSiswaInfoPlain } from '../koreksi-utils'
import type { TransaksiSesiTutupItem } from '../types'

interface KoreksiTransaksiTabProps {
  isLoading: boolean
  errorTransaksi: string | null
  txSearchQuery: string
  txStatusFilter: string
  filteredTransaksi: TransaksiSesiTutupItem[]
  onSearchChange: (val: string) => void
  onStatusFilterChange: (val: string) => void
  onResetFilters: () => void
  onRetry: () => void
  onSelectTxForKoreksi: (tx: TransaksiSesiTutupItem) => void
}

export function KoreksiTransaksiTab({
  isLoading,
  errorTransaksi,
  txSearchQuery,
  txStatusFilter,
  filteredTransaksi,
  onSearchChange,
  onStatusFilterChange,
  onResetFilters,
  onRetry,
  onSelectTxForKoreksi,
}: KoreksiTransaksiTabProps) {
  return (
    <TabsContent value='transaksi-lampau' className='space-y-4'>
      {errorTransaksi && (
        <Alert variant='destructive' role='alert' className='text-xs'>
          <AlertCircle className='h-4 w-4' />
          <AlertTitle className='font-semibold'>Gagal Memuat Transaksi Sesi Tutup</AlertTitle>
          <AlertDescription className='mt-1 flex items-center justify-between gap-2'>
            <span>{errorTransaksi}</span>
            <Button
              variant='outline'
              size='sm'
              onClick={onRetry}
              className='h-6 px-2 text-[11px]'
            >
              Coba Lagi
            </Button>
          </AlertDescription>
        </Alert>
      )}

      <TableToolbar
        searchPlaceholder='Cari no. transaksi, nama siswa, kasir...'
        searchValue={txSearchQuery}
        onSearchChange={onSearchChange}
        searchClassName='w-[200px] sm:w-[260px] lg:w-[320px]'
        filters={[
          {
            title: 'Status Koreksi',
            options: [
              { label: 'Bisa Dikoreksi', value: 'BISA_DIKOREKSI' },
              { label: 'Sudah Dibalik', value: 'DIKOREKSI' },
              { label: 'Transaksi Refund', value: 'VOID' },
            ],
            selectedValues: txStatusFilter !== 'ALL' ? [txStatusFilter] : [],
            onSelect: (vals) => onStatusFilterChange(vals[0] || 'ALL'),
            isSingleSelect: true,
          },
        ]}
        isFiltered={Boolean(txSearchQuery || txStatusFilter !== 'ALL')}
        onReset={onResetFilters}
      />

      <Card className='p-0 gap-0 overflow-hidden'>
        <CardHeader className='border-b border-border bg-muted/30 px-6 py-4'>
          <div className='flex flex-wrap items-center justify-between gap-2'>
            <div>
              <CardTitle className='text-base font-semibold'>
                Transaksi Kasir Sesi Lampau
              </CardTitle>
              <CardDescription className='mt-0.5 text-xs'>
                Pilih transaksi bermasalah pada sesi yang telah ditutup untuk memproses pengembalian saldo secara resmi
              </CardDescription>
            </div>
            <Badge
              variant='outline'
              className='rounded-full border-border bg-muted/50 px-2.5 py-0.5 font-mono text-xs font-medium text-muted-foreground tabular-nums'
            >
              {filteredTransaksi.length} Transaksi Kandidat
            </Badge>
          </div>
        </CardHeader>
        <CardContent className='p-0'>
          <div className='overflow-x-auto'>
            <Table>
              <TableHeader className='bg-muted/50'>
                <TableRow className='border-b border-border hover:bg-transparent'>
                  <TableHead className='w-12 text-center text-xs font-semibold uppercase tracking-wider text-muted-foreground'>No.</TableHead>
                  <TableHead className='text-xs font-semibold uppercase tracking-wider text-muted-foreground'>ID Transaksi & Waktu</TableHead>
                  <TableHead className='text-xs font-semibold uppercase tracking-wider text-muted-foreground'>Sesi Kasir & Petugas</TableHead>
                  <TableHead className='text-xs font-semibold uppercase tracking-wider text-muted-foreground'>Subjek Pembeli</TableHead>
                  <TableHead className='text-xs font-semibold uppercase tracking-wider text-muted-foreground'>Rincian / Info Belanja</TableHead>
                  <TableHead className='text-right text-xs font-semibold uppercase tracking-wider text-muted-foreground'>Total Belanja</TableHead>
                  <TableHead className='text-center text-xs font-semibold uppercase tracking-wider text-muted-foreground'>Status</TableHead>
                  <TableHead className='pr-6 text-right text-xs font-semibold uppercase tracking-wider text-muted-foreground'>Aksi Otorisasi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow>
                    <TableCell colSpan={8} className='h-32 text-center text-muted-foreground'>
                      <div className='flex flex-col items-center justify-center space-y-2'>
                        <Loader2 className='size-6 animate-spin text-muted-foreground' />
                        <p className='text-sm text-muted-foreground'>
                          Memuat data transaksi sesi tutup...
                        </p>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : filteredTransaksi.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className='h-32 text-center text-muted-foreground'>
                      <div className='flex flex-col items-center justify-center space-y-2'>
                        <ReceiptText className='h-8 w-8 text-muted-foreground/40' />
                        <p className='text-sm'>
                          Tidak ada transaksi sesi tutup yang sesuai kriteria pencarian.
                        </p>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredTransaksi.map((tx, idx) => (
                    <TableRow
                      key={tx.id}
                      className='border-b border-border last:border-b-0 hover:bg-muted/30'
                    >
                      <TableCell className='text-center font-mono text-xs text-muted-foreground tabular-nums'>
                        {idx + 1}
                      </TableCell>
                      <TableCell className='font-mono text-xs tabular-nums'>
                        <div className='font-bold text-foreground'>{tx.id}</div>
                        <div className='text-[11px] text-muted-foreground'>
                          {formatDateTime(tx.waktu)}
                        </div>
                      </TableCell>

                      <TableCell className='text-xs'>
                        <div className='font-medium text-foreground tabular-nums'>
                          Sesi #{tx.sesi_kasir_id} ({tx.titik_kasir})
                        </div>
                        <div className='text-[11px] text-muted-foreground'>
                          Kasir: {tx.petugas_kasir}
                        </div>
                      </TableCell>

                      <TableCell className='text-xs'>
                        <div className='font-semibold text-foreground'>{tx.siswa_nama}</div>
                        <div className='text-[11px] text-muted-foreground tabular-nums'>
                          {formatSiswaInfoPlain(tx.siswa_info)}
                        </div>
                      </TableCell>

                      <TableCell className='text-xs'>
                        {tx.items && tx.items.length > 0 ? (
                          <div className='space-y-0.5 tabular-nums'>
                            {tx.items.map((it, itemIdx) => (
                              <div key={itemIdx} className='text-[11px] text-muted-foreground'>
                                {it.qty}x {it.nama} ({formatRupiah(it.subtotal)})
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className='text-[11px] text-muted-foreground tabular-nums'>
                            {tx.kartu_uid ? `Kartu UID: ${tx.kartu_uid}` : 'Transaksi Kasir POS'}
                          </div>
                        )}
                      </TableCell>

                      <TableCell className='text-right font-mono text-xs font-bold text-primary tabular-nums'>
                        {formatRupiah(tx.total)}
                      </TableCell>

                      <TableCell className='text-center'>
                        {tx.status === 'DIKOREKSI' ? (
                          <Badge
                            variant='outline'
                            className='rounded-full border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300'
                          >
                            Telah Dikoreksi{' '}
                            {tx.koreksi_referensi_id ? `(${tx.koreksi_referensi_id})` : ''}
                          </Badge>
                        ) : tx.status === 'VOID' ? (
                          <Badge
                            variant='outline'
                            className='rounded-full border-red-200 bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300'
                          >
                            Refund{' '}
                            {tx.alasanVoid
                              ? `(${tx.alasanVoid.replace(/\s*\(demo void\)/gi, '').trim()})`
                              : ''}
                          </Badge>
                        ) : (
                          <Badge
                            variant='outline'
                            className='rounded-full border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300'
                          >
                            Selesai (Terkunci)
                          </Badge>
                        )}
                      </TableCell>

                      <TableCell className='pr-6 text-right'>
                        {tx.status === 'DIKOREKSI' ? (
                          <span className='text-xs text-muted-foreground italic'>
                            Sudah Dibalik
                          </span>
                        ) : tx.status === 'VOID' || tx.dapatDikoreksi === false ? (
                          <span className='text-xs text-muted-foreground italic'>
                            Tidak Dapat Dikoreksi
                          </span>
                        ) : (
                          <Button
                            size='sm'
                            onClick={() => onSelectTxForKoreksi(tx)}
                            className='h-8 gap-1 text-xs'
                          >
                            <RotateCcw className='h-3.5 w-3.5' />
                            Koreksi Pembalik
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </TabsContent>
  )
}
