import { FileText, Loader2 } from 'lucide-react'
import { TableToolbar } from '@/components/data-table'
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
import { formatDateTime, formatRupiah, formatTableEnumLabel } from '@/lib/formatters'
import { resolveTitikDanPetugas, type RiwayatBelanjaSiswaItem } from '../types'

interface RiwayatSiswaTableProps {
  isLoading: boolean
  filteredRiwayat: RiwayatBelanjaSiswaItem[]
  searchFilter: string
  jenisFilter: string
  onSearchFilterChange: (val: string) => void
  onJenisFilterChange: (val: string) => void
  onResetFilters: () => void
  onSelectReceipt: (trx: RiwayatBelanjaSiswaItem) => void
}

export function RiwayatSiswaTable({
  isLoading,
  filteredRiwayat,
  searchFilter,
  jenisFilter,
  onSearchFilterChange,
  onJenisFilterChange,
  onResetFilters,
  onSelectReceipt,
}: RiwayatSiswaTableProps) {
  return (
    <div className='space-y-4'>
      <TableToolbar
        searchPlaceholder='Cari transaksi / menu...'
        searchValue={searchFilter}
        onSearchChange={onSearchFilterChange}
        filters={[
          {
            title: 'Mutasi',
            options: [
              { label: 'Belanja Kasir', value: 'BELANJA' },
              { label: 'Top-up Tunai TU', value: 'TOPUP_TUNAI' },
              { label: 'Koreksi Bendahara', value: 'KOREKSI' },
              { label: 'Refund Transaksi', value: 'VOID' },
            ],
            selectedValues: jenisFilter !== 'ALL' ? [jenisFilter] : [],
            onSelect: (vals) => onJenisFilterChange(vals[0] || 'ALL'),
            isSingleSelect: true,
          },
        ]}
        isFiltered={Boolean(searchFilter || jenisFilter !== 'ALL')}
        onReset={onResetFilters}
      />

      <Card className='p-0 gap-0 overflow-hidden'>
        <CardHeader className='border-b border-border bg-muted/30 px-6 py-4'>
          <CardTitle className='text-base font-bold'>
            Histori Transaksi Lengkap Siswa
          </CardTitle>
          <CardDescription>
            Daftar transaksi kasir, top-up, refund transaksi, dan mutasi saldo untuk menjawab pertanyaan orang tua.
          </CardDescription>
        </CardHeader>

        <CardContent className='p-0'>
          <Table>
            <TableHeader className='bg-muted/50'>
              <TableRow className='border-b border-border hover:bg-transparent'>
                <TableHead className='w-12 text-center text-xs font-semibold uppercase tracking-wider text-muted-foreground'>No.</TableHead>
                <TableHead className='text-xs font-semibold uppercase tracking-wider text-muted-foreground'>Waktu & Tanggal</TableHead>
                <TableHead className='text-xs font-semibold uppercase tracking-wider text-muted-foreground'>No. Referensi</TableHead>
                <TableHead className='text-center text-xs font-semibold uppercase tracking-wider text-muted-foreground'>Jenis</TableHead>
                <TableHead className='text-xs font-semibold uppercase tracking-wider text-muted-foreground'>Titik Kasir & Petugas</TableHead>
                <TableHead className='text-xs font-semibold uppercase tracking-wider text-muted-foreground'>Rincian Menu / Deskripsi</TableHead>
                <TableHead className='text-right text-xs font-semibold uppercase tracking-wider text-muted-foreground'>Nominal</TableHead>
                <TableHead className='text-right text-xs font-semibold uppercase tracking-wider text-muted-foreground'>Saldo Sisa</TableHead>
                <TableHead className='text-center text-xs font-semibold uppercase tracking-wider text-muted-foreground'>Struk</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={9} className='h-32 text-center text-muted-foreground'>
                    <div className='flex items-center justify-center gap-2'>
                      <Loader2 className='h-4 w-4 animate-spin' />
                      <span>Memuat histori transaksi siswa...</span>
                    </div>
                  </TableCell>
                </TableRow>
              ) : filteredRiwayat.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className='h-24 text-center text-muted-foreground'>
                    {searchFilter || jenisFilter !== 'ALL'
                      ? 'Tidak ditemukan transaksi untuk kriteria pencarian ini.'
                      : 'Siswa ini belum memiliki histori transaksi atau saldo di kantin.'}
                  </TableCell>
                </TableRow>
              ) : (
                filteredRiwayat.map((trx, idx) => (
                  <TableRow key={trx.id} className='border-b border-border last:border-b-0'>
                    <TableCell className='text-center text-xs text-muted-foreground font-mono tabular-nums'>
                      {idx + 1}
                    </TableCell>
                    <TableCell className='text-xs font-medium whitespace-nowrap tabular-nums'>
                      {formatDateTime(trx.waktu)}
                    </TableCell>
                    <TableCell className='font-mono text-xs text-muted-foreground tabular-nums'>
                      {trx.referensiId}
                    </TableCell>
                    <TableCell className='text-center'>
                      <Badge
                        variant='outline'
                        className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          trx.jenis === 'BELANJA'
                            ? 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-300'
                            : trx.jenis.startsWith('TOPUP')
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300'
                            : trx.jenis === 'VOID'
                            ? 'border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300'
                            : 'border-purple-200 bg-purple-50 text-purple-700 dark:border-purple-900/60 dark:bg-purple-950/40 dark:text-purple-300'
                        }`}
                      >
                        {formatTableEnumLabel(trx.jenis === 'VOID' ? 'REFUND' : trx.jenis)}
                      </Badge>
                    </TableCell>
                    <TableCell className='text-xs'>
                      <div className='font-medium text-foreground'>
                        {resolveTitikDanPetugas(trx).titik}
                      </div>
                      <div className='text-[11px] text-muted-foreground'>
                        {resolveTitikDanPetugas(trx).petugas}
                      </div>
                    </TableCell>
                    <TableCell className='text-xs max-w-xs'>
                      {trx.items && trx.items.length > 0 ? (
                        <div className='space-y-0.5'>
                          {trx.items.map((it, iIdx) => (
                            <div key={iIdx} className='flex justify-between gap-2'>
                              <span className='font-medium'>
                                {it.qty}x {it.nama}
                              </span>
                              <span className='text-muted-foreground font-mono tabular-nums'>
                                {formatRupiah(it.subtotal)}
                              </span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <span className='text-muted-foreground'>{trx.keterangan}</span>
                      )}
                    </TableCell>
                    <TableCell
                      className={`text-right font-mono font-bold text-sm tabular-nums ${
                        trx.arah === 'DEBIT'
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {trx.arah === 'DEBIT'
                        ? `− ${formatRupiah(trx.nominal)}`
                        : `+ ${formatRupiah(trx.nominal)}`}
                    </TableCell>
                    <TableCell className='text-right font-mono font-bold text-xs text-primary tabular-nums'>
                      {formatRupiah(trx.saldoSetelah)}
                    </TableCell>
                    <TableCell className='text-center'>
                      <Button
                        variant='ghost'
                        size='sm'
                        onClick={() => onSelectReceipt(trx)}
                        className='h-8 text-xs gap-1 text-primary hover:text-primary font-medium'
                        title='Lihat Bukti Struk'
                      >
                        <FileText className='h-3.5 w-3.5' />
                        <span>Lihat</span>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}
