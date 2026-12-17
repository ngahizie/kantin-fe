import { AlertTriangle, CheckCircle2, Eye, Loader2, Printer } from 'lucide-react'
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
import { formatRupiah, formatTimeWithZone } from '@/lib/formatters'
import {
  isSetoranConfirmed,
  isSetoranWaiting,
  type SetoranKasItem,
} from '../types'

interface SetoranKasTableCardProps {
  dateFilterLabel: string
  filteredList: SetoranKasItem[]
  isLoading: boolean
  canConfirmSetoran: boolean
  onConfirmClick: (item: SetoranKasItem) => void
  onDetailClick: (item: SetoranKasItem) => void
  onPrintClick: (item: SetoranKasItem) => void
}

export function SetoranKasTableCard({
  dateFilterLabel,
  filteredList,
  isLoading,
  canConfirmSetoran,
  onConfirmClick,
  onDetailClick,
  onPrintClick,
}: SetoranKasTableCardProps) {
  return (
    <Card className='p-0 gap-0 overflow-hidden'>
      <CardHeader className='border-b border-border bg-muted/30 px-6 py-4'>
        <div className='flex flex-wrap items-center justify-between gap-2'>
          <div>
            <CardTitle className='text-base font-semibold'>
              Daftar Rekapitulasi Kas TU Per Petugas ({dateFilterLabel})
            </CardTitle>
            <CardDescription className='mt-0.5 text-xs'>
              Rincian setoran uang tunai dari seluruh petugas TU kepada Bendahara Sekolah
            </CardDescription>
          </div>
          <Badge
            variant='outline'
            className='rounded-full border-border bg-muted/50 px-2.5 py-0.5 font-mono text-xs font-medium text-muted-foreground tabular-nums'
          >
            {filteredList.length} Petugas TU Terdaftar
          </Badge>
        </div>
      </CardHeader>
      <CardContent className='p-0'>
        <div className='overflow-x-auto'>
          <Table>
            <TableHeader className='bg-muted/50'>
              <TableRow className='border-b border-border hover:bg-transparent'>
                <TableHead className='w-12 text-center text-xs font-semibold uppercase tracking-wider text-muted-foreground'>
                  No.
                </TableHead>
                <TableHead className='text-xs font-semibold uppercase tracking-wider text-muted-foreground'>
                  ID & Tanggal
                </TableHead>
                <TableHead className='text-xs font-semibold uppercase tracking-wider text-muted-foreground'>
                  Petugas TU
                </TableHead>
                <TableHead className='text-xs font-semibold uppercase tracking-wider text-muted-foreground'>
                  Rincian Top-up
                </TableHead>
                <TableHead className='text-right text-xs font-semibold uppercase tracking-wider text-muted-foreground'>
                  Catatan Sistem
                </TableHead>
                <TableHead className='text-right text-xs font-semibold uppercase tracking-wider text-muted-foreground'>
                  Uang Tunai
                </TableHead>
                <TableHead className='text-center text-xs font-semibold uppercase tracking-wider text-muted-foreground'>
                  Selisih
                </TableHead>
                <TableHead className='text-center text-xs font-semibold uppercase tracking-wider text-muted-foreground'>
                  Status
                </TableHead>
                <TableHead className='text-xs font-semibold uppercase tracking-wider text-muted-foreground'>
                  Verifikasi Bendahara
                </TableHead>
                <TableHead className='pr-6 text-right text-xs font-semibold uppercase tracking-wider text-muted-foreground'>
                  Aksi
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={10} className='h-32 text-center text-muted-foreground'>
                    <div className='flex flex-col items-center justify-center space-y-2'>
                      <Loader2 className='size-6 animate-spin text-muted-foreground' />
                      <p className='text-sm text-muted-foreground'>
                        Memuat data rekapitulasi setoran kas TU...
                      </p>
                    </div>
                  </TableCell>
                </TableRow>
              ) : filteredList.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={10} className='h-32 text-center text-muted-foreground'>
                    <p className='text-sm'>
                      Tidak ada data setoran kas TU untuk tanggal dan filter ini.
                    </p>
                  </TableCell>
                </TableRow>
              ) : (
                filteredList.map((item, idx) => (
                  <TableRow
                    key={item.id}
                    className='border-b border-border last:border-b-0 hover:bg-muted/30'
                  >
                    <TableCell className='text-center font-mono text-xs text-muted-foreground tabular-nums'>
                      {idx + 1}
                    </TableCell>
                    <TableCell className='font-mono text-xs tabular-nums'>
                      <div className='font-semibold text-foreground'>{item.id}</div>
                      <div className='text-[11px] text-muted-foreground'>{item.tanggal}</div>
                    </TableCell>

                    <TableCell>
                      <div className='text-xs font-medium'>{item.petugas_nama}</div>
                      {item.petugas_nip && (
                        <div className='font-mono text-[11px] text-muted-foreground tabular-nums'>
                          NIP: {item.petugas_nip}
                        </div>
                      )}
                    </TableCell>

                    <TableCell>
                      <div className='text-xs font-medium tabular-nums'>
                        {item.total_transaksi} Transaksi
                      </div>
                      <div className='text-[11px] text-muted-foreground tabular-nums'>
                        Topup Siswa: {formatRupiah(item.total_topup_siswa)}
                      </div>
                    </TableCell>

                    <TableCell className='text-right font-mono text-xs font-semibold text-primary tabular-nums'>
                      {formatRupiah(item.total_sistem)}
                    </TableCell>

                    <TableCell className='text-right font-mono text-xs font-medium tabular-nums'>
                      {item.uang_fisik !== null ? (
                        <span className='font-semibold text-emerald-700 dark:text-emerald-400'>
                          {formatRupiah(item.uang_fisik)}
                        </span>
                      ) : (
                        <span className='text-muted-foreground italic'>Belum disetor</span>
                      )}
                    </TableCell>

                    <TableCell className='text-center'>
                      {item.selisih === null ? (
                        <span className='text-xs text-muted-foreground'>-</span>
                      ) : item.selisih === 0 ? (
                        <Badge
                          variant='outline'
                          className='rounded-full border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 tabular-nums dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300'
                        >
                          Cocok (Rp 0)
                        </Badge>
                      ) : item.selisih < 0 ? (
                        <Badge
                          variant='outline'
                          className='rounded-full border-red-200 bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-700 tabular-nums dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300'
                        >
                          Kurang -{formatRupiah(Math.abs(item.selisih))}
                        </Badge>
                      ) : (
                        <Badge
                          variant='outline'
                          className='rounded-full border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700 tabular-nums dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-300'
                        >
                          Lebih +{formatRupiah(item.selisih)}
                        </Badge>
                      )}
                    </TableCell>

                    <TableCell className='text-center'>
                      {isSetoranConfirmed(item.status) ? (
                        <Badge
                          variant='outline'
                          className='gap-1 rounded-full border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300'
                        >
                          <CheckCircle2 className='h-3 w-3' />
                          Selesai
                        </Badge>
                      ) : (
                        <Badge
                          variant='outline'
                          className='gap-1 rounded-full border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300'
                        >
                          <AlertTriangle className='h-3 w-3' />
                          Menunggu Setoran
                        </Badge>
                      )}
                    </TableCell>

                    <TableCell>
                      {isSetoranConfirmed(item.status) ? (
                        <div className='text-xs'>
                          <div className='font-medium text-foreground'>{item.bendahara_nama}</div>
                          <div className='text-[11px] text-muted-foreground tabular-nums'>
                            {item.konfirmasi_pada
                              ? formatTimeWithZone(item.konfirmasi_pada)
                              : '-'}
                          </div>
                          {item.catatan && (
                            <div className='max-w-[180px] truncate text-[11px] text-muted-foreground italic'>
                              "{item.catatan}"
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className='text-xs text-muted-foreground italic'>-</span>
                      )}
                    </TableCell>

                    <TableCell className='pr-6 text-right'>
                      <div className='flex items-center justify-end gap-1.5'>
                        {canConfirmSetoran && isSetoranWaiting(item.status) && (
                          <Button
                            size='sm'
                            onClick={() => onConfirmClick(item)}
                            className='h-8 gap-1 text-xs font-semibold'
                          >
                            <CheckCircle2 className='h-3.5 w-3.5' />
                            Terima Kas
                          </Button>
                        )}

                        <Button
                          variant='outline'
                          size='sm'
                          onClick={() => onDetailClick(item)}
                          className='h-8 gap-1 text-xs'
                          title='Lihat Rincian Transaksi Top-up Petugas'
                        >
                          <Eye className='h-3.5 w-3.5' />
                          Rincian
                        </Button>

                        <Button
                          variant='ghost'
                          size='icon'
                          onClick={() => onPrintClick(item)}
                          className='size-8 text-muted-foreground hover:text-foreground'
                          title='Cetak Berita Acara Setoran Kas'
                        >
                          <Printer className='h-4 w-4' />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  )
}
