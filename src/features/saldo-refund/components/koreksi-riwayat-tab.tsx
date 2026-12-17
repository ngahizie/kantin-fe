import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  FileCheck2,
  Loader2,
  Printer,
} from 'lucide-react'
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
import type { MutasiKoreksiItem } from '../types'

interface KoreksiRiwayatTabProps {
  isLoading: boolean
  errorKoreksi: string | null
  searchQuery: string
  arahFilter: string
  filteredKoreksi: MutasiKoreksiItem[]
  onSearchChange: (val: string) => void
  onArahFilterChange: (val: string) => void
  onResetFilters: () => void
  onRetry: () => void
  onPrintBeritaAcara: (item: MutasiKoreksiItem) => void
}

export function KoreksiRiwayatTab({
  isLoading,
  errorKoreksi,
  searchQuery,
  arahFilter,
  filteredKoreksi,
  onSearchChange,
  onArahFilterChange,
  onResetFilters,
  onRetry,
  onPrintBeritaAcara,
}: KoreksiRiwayatTabProps) {
  return (
    <TabsContent value='riwayat' className='space-y-4'>
      {errorKoreksi && (
        <Alert variant='destructive' role='alert' className='text-xs'>
          <AlertCircle className='h-4 w-4' />
          <AlertTitle className='font-semibold'>Gagal Memuat Data Mutasi</AlertTitle>
          <AlertDescription className='mt-1 flex items-center justify-between gap-2'>
            <span>{errorKoreksi}</span>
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
        searchPlaceholder='Cari berita acara, nama siswa, alasan...'
        searchValue={searchQuery}
        onSearchChange={onSearchChange}
        searchClassName='w-[200px] sm:w-[260px] lg:w-[320px]'
        filters={[
          {
            title: 'Arah Mutasi',
            options: [
              { label: 'Kurangi Saldo Siswa', value: 'DEBIT' },
              { label: 'Tambah Saldo Siswa', value: 'KREDIT' },
            ],
            selectedValues: arahFilter !== 'ALL' ? [arahFilter] : [],
            onSelect: (vals) => onArahFilterChange(vals[0] || 'ALL'),
            isSingleSelect: true,
          },
        ]}
        isFiltered={Boolean(searchQuery || arahFilter !== 'ALL')}
        onReset={onResetFilters}
      />

      <Card className='p-0 gap-0 overflow-hidden'>
        <CardHeader className='border-b border-border bg-muted/30 px-6 py-4'>
          <div className='flex flex-wrap items-center justify-between gap-2'>
            <div>
              <CardTitle className='text-base font-semibold'>
                Riwayat Resmi Penyesuaian Saldo
              </CardTitle>
              <CardDescription className='mt-0.5 text-xs'>
                Daftar penyesuaian saldo resmi yang diperiksa dan disetujui oleh Bendahara Sekolah
              </CardDescription>
            </div>
            <Badge
              variant='outline'
              className='rounded-full border-border bg-muted/50 px-2.5 py-0.5 font-mono text-xs font-medium text-muted-foreground tabular-nums'
            >
              {filteredKoreksi.length} Catatan Penyesuaian
            </Badge>
          </div>
        </CardHeader>
        <CardContent className='p-0'>
          <div className='overflow-x-auto'>
            <Table>
              <TableHeader className='bg-muted/50'>
                <TableRow className='border-b border-border hover:bg-transparent'>
                  <TableHead className='w-12 text-center text-xs font-semibold uppercase tracking-wider text-muted-foreground'>No.</TableHead>
                  <TableHead className='text-xs font-semibold uppercase tracking-wider text-muted-foreground'>No. Berita Acara & Waktu</TableHead>
                  <TableHead className='text-xs font-semibold uppercase tracking-wider text-muted-foreground'>Subjek Pemilik</TableHead>
                  <TableHead className='text-xs font-semibold uppercase tracking-wider text-muted-foreground'>Jenis Masalah</TableHead>
                  <TableHead className='text-center text-xs font-semibold uppercase tracking-wider text-muted-foreground'>Jenis Perubahan</TableHead>
                  <TableHead className='text-right text-xs font-semibold uppercase tracking-wider text-muted-foreground'>Nominal</TableHead>
                  <TableHead className='text-right text-xs font-semibold uppercase tracking-wider text-muted-foreground'>Saldo (Sebelum → Sesudah)</TableHead>
                  <TableHead className='text-xs font-semibold uppercase tracking-wider text-muted-foreground'>Alasan Penyesuaian</TableHead>
                  <TableHead className='text-xs font-semibold uppercase tracking-wider text-muted-foreground'>Bendahara</TableHead>
                  <TableHead className='pr-6 text-right text-xs font-semibold uppercase tracking-wider text-muted-foreground'>Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow>
                    <TableCell colSpan={10} className='h-32 text-center text-muted-foreground'>
                      <div className='flex flex-col items-center justify-center space-y-2'>
                        <Loader2 className='size-6 animate-spin text-muted-foreground' />
                        <p className='text-sm text-muted-foreground'>Memuat data mutasi koreksi...</p>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : filteredKoreksi.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={10} className='h-32 text-center text-muted-foreground'>
                      <div className='flex flex-col items-center justify-center space-y-2'>
                        <FileCheck2 className='h-8 w-8 text-muted-foreground/40' />
                        <p className='text-sm'>
                          Tidak ada rekaman mutasi koreksi sesuai filter pencarian.
                        </p>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredKoreksi.map((k, idx) => (
                    <TableRow
                      key={k.id}
                      className='border-b border-border last:border-b-0 hover:bg-muted/30'
                    >
                      <TableCell className='text-center font-mono text-xs text-muted-foreground tabular-nums'>
                        {idx + 1}
                      </TableCell>
                      <TableCell className='font-mono text-xs tabular-nums'>
                        <div className='font-bold text-foreground'>{k.referensi_id}</div>
                        <div className='text-[11px] text-muted-foreground'>
                          {formatDateTime(k.waktu)}
                        </div>
                      </TableCell>

                      <TableCell className='text-xs'>
                        <div className='font-semibold text-foreground'>{k.siswa_nama}</div>
                        <div className='text-[11px] text-muted-foreground tabular-nums'>
                          {formatSiswaInfoPlain(k.siswa_info)}
                        </div>
                      </TableCell>

                      <TableCell>
                        {k.jenis_koreksi === 'SALAH_INPUT_TOPUP' ? (
                          <Badge
                            variant='outline'
                            className='rounded-full border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300'
                          >
                            Salah Topup TU
                          </Badge>
                        ) : k.jenis_koreksi === 'PEMBALIK_TRANSAKSI_KASIR' ? (
                          <Badge
                            variant='outline'
                            className='rounded-full border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-300'
                          >
                            Pembalik Kasir Sesi Tutup
                          </Badge>
                        ) : (
                          <Badge
                            variant='outline'
                            className='rounded-full border-purple-200 bg-purple-50 px-2.5 py-0.5 text-xs font-medium text-purple-700 dark:border-purple-900/60 dark:bg-purple-950/40 dark:text-purple-300'
                          >
                            Penyesuaian Saldo
                          </Badge>
                        )}
                      </TableCell>

                      <TableCell className='text-center'>
                        {k.arah === 'DEBIT' ? (
                          <Badge
                            variant='outline'
                            className='gap-1 rounded-full border-red-200 bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300'
                          >
                            <ArrowDownRight className='h-3 w-3' />
                            Pengurangan Saldo
                          </Badge>
                        ) : (
                          <Badge
                            variant='outline'
                            className='gap-1 rounded-full border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300'
                          >
                            <ArrowUpRight className='h-3 w-3' />
                            Penambahan Saldo
                          </Badge>
                        )}
                      </TableCell>

                      <TableCell className='text-right font-mono text-xs font-bold tabular-nums'>
                        <span
                          className={
                            k.arah === 'DEBIT'
                              ? 'text-destructive'
                              : 'text-emerald-700 dark:text-emerald-400'
                          }
                        >
                          {k.arah === 'DEBIT' ? '-' : '+'}
                          {formatRupiah(k.nominal)}
                        </span>
                      </TableCell>

                      <TableCell className='text-right font-mono text-xs tabular-nums'>
                        <span className='text-muted-foreground'>
                          {formatRupiah(k.saldo_sebelum)}
                        </span>{' '}
                        →{' '}
                        <span className='font-bold text-foreground'>
                          {formatRupiah(k.saldo_setelah)}
                        </span>
                      </TableCell>

                      <TableCell className='max-w-[240px] text-xs'>
                        <div className='line-clamp-2 text-muted-foreground' title={k.alasan}>
                          "{k.alasan}"
                        </div>
                        {k.transaksi_terkait_id && (
                          <div className='mt-0.5 font-mono text-[10px] text-primary tabular-nums'>
                            Terkait: {k.transaksi_terkait_id}
                            {k.sesi_kasir_id ? ` (Sesi #${k.sesi_kasir_id})` : ''}
                          </div>
                        )}
                      </TableCell>

                      <TableCell className='text-xs'>
                        <div className='font-medium text-foreground'>{k.bendahara_nama}</div>
                      </TableCell>

                      <TableCell className='pr-6 text-right'>
                        <Button
                          variant='outline'
                          size='sm'
                          onClick={() => onPrintBeritaAcara(k)}
                          className='h-8 gap-1 text-xs'
                        >
                          <Printer className='h-3.5 w-3.5' />
                          Berita Acara
                        </Button>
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
