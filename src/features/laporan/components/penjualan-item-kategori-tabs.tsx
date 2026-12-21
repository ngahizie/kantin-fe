import { Loader2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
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
import { formatMargin, getCategoryBadgeClass } from '../laporan-utils'
import {
  getItemHarga,
  getItemId,
  getItemLaba,
  getItemMargin,
  getItemModal,
  getItemOmset,
  getItemUnitModal,
  getKatId,
  getKatLaba,
  getKatMargin,
  getKatModal,
  getKatOmset,
} from '../penjualan-utils'
import type { BarisPenjualanItem, BarisPenjualanKategori } from '../types'

interface PenjualanItemTabProps {
  isAdmin: boolean
  isLoading: boolean
  filteredItems: BarisPenjualanItem[]
}

export function PenjualanItemTab({
  isAdmin,
  isLoading,
  filteredItems,
}: PenjualanItemTabProps) {
  return (
    <TabsContent value='item' className='space-y-4'>
      <Card className='p-0 gap-0 overflow-hidden'>
        <CardHeader className='border-b border-border bg-muted/30 px-6 py-4'>
          <CardTitle className='text-base font-bold'>
            {isAdmin ? 'Penjualan per Item Menu' : 'Penjualan & Keuntungan per Item Menu'}
          </CardTitle>
          <CardDescription>
            {isAdmin
              ? 'Peringkat menu berdasarkan jumlah terjual dan total penjualan.'
              : 'Peringkat menu berdasarkan jumlah terjual, harga modal, dan keuntungannya.'}
          </CardDescription>
        </CardHeader>
        <CardContent className='p-0'>
          <Table>
            <TableHeader className='bg-muted/50'>
              <TableRow className='border-b border-border hover:bg-transparent'>
                <TableHead className='w-12 text-center text-xs font-semibold uppercase tracking-wider text-muted-foreground'>No.</TableHead>
                <TableHead className='text-xs font-semibold uppercase tracking-wider text-muted-foreground'>Nama Menu</TableHead>
                <TableHead className='text-xs font-semibold uppercase tracking-wider text-muted-foreground'>Kategori</TableHead>
                <TableHead className='text-right text-xs font-semibold uppercase tracking-wider text-muted-foreground'>Qty</TableHead>
                <TableHead className='text-right text-xs font-semibold uppercase tracking-wider text-muted-foreground'>Harga Satuan</TableHead>
                {!isAdmin && (
                  <TableHead className='text-right text-xs font-semibold uppercase tracking-wider text-muted-foreground'>Modal Satuan</TableHead>
                )}
                <TableHead className='text-right text-xs font-semibold uppercase tracking-wider text-muted-foreground'>Total Penjualan</TableHead>
                {!isAdmin && (
                  <>
                    <TableHead className='text-right text-xs font-semibold uppercase tracking-wider text-muted-foreground'>Total Modal</TableHead>
                    <TableHead className='text-right text-xs font-semibold uppercase tracking-wider text-primary'>Keuntungan</TableHead>
                    <TableHead className='text-center text-xs font-semibold uppercase tracking-wider text-muted-foreground'>Persen Untung</TableHead>
                  </>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={isAdmin ? 6 : 10} className='h-32 text-center text-muted-foreground'>
                    <div className='flex items-center justify-center gap-2'>
                      <Loader2 className='h-4 w-4 animate-spin' />
                      <span>Memuat rincian penjualan per menu...</span>
                    </div>
                  </TableCell>
                </TableRow>
              ) : filteredItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={isAdmin ? 6 : 10} className='h-24 text-center text-muted-foreground'>
                    Tidak ada data item yang cocok.
                  </TableCell>
                </TableRow>
              ) : (
                filteredItems.map((item, idx) => {
                  const itemMargin = getItemMargin(item)
                  return (
                    <TableRow key={getItemId(item) || idx} className='border-b border-border last:border-b-0'>
                      <TableCell className='text-center text-xs text-muted-foreground font-mono tabular-nums'>
                        {idx + 1}
                      </TableCell>
                      <TableCell className='font-semibold text-sm'>{item.nama}</TableCell>
                      <TableCell>
                        <Badge
                          variant='outline'
                          className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${getCategoryBadgeClass(item.kategoriNama)}`}
                        >
                          {item.kategoriNama || 'Umum'}
                        </Badge>
                      </TableCell>
                      <TableCell className='text-right font-mono font-bold tabular-nums'>
                        {formatNumber(item.qty ?? 0)}
                      </TableCell>
                      <TableCell className='text-right font-mono text-xs tabular-nums'>
                        {formatRupiah(getItemHarga(item))}
                      </TableCell>
                      {!isAdmin && (
                        <TableCell className='text-right font-mono text-xs text-muted-foreground tabular-nums'>
                          {formatRupiah(getItemUnitModal(item))}
                        </TableCell>
                      )}
                      <TableCell className='text-right font-mono font-bold text-sm tabular-nums'>
                        {formatRupiah(getItemOmset(item))}
                      </TableCell>
                      {!isAdmin && (
                        <>
                          <TableCell className='text-right font-mono text-xs text-muted-foreground tabular-nums'>
                            {formatRupiah(getItemModal(item))}
                          </TableCell>
                          <TableCell className='text-right font-mono font-bold text-sm text-blue-600 dark:text-blue-400 tabular-nums'>
                            {formatRupiah(getItemLaba(item))}
                          </TableCell>
                          <TableCell className='text-center'>
                            <Badge
                              variant='outline'
                              className={`rounded-full px-2.5 py-0.5 font-mono text-xs font-medium tabular-nums ${
                                (itemMargin || 0) >= 35
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300'
                                  : (itemMargin || 0) >= 20
                                  ? 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-300'
                                  : 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300'
                              }`}
                            >
                              {formatMargin(itemMargin)}
                            </Badge>
                          </TableCell>
                        </>
                      )}
                    </TableRow>
                  )
                })
              )}
            </TableBody>
            {filteredItems.length > 0 && (() => {
              const fQty = filteredItems.reduce((acc, i) => acc + (i.qty || 0), 0)
              const fOmset = filteredItems.reduce((acc, i) => acc + getItemOmset(i), 0)
              const fModal = filteredItems.reduce((acc, i) => acc + getItemModal(i), 0)
              const fLaba = filteredItems.reduce((acc, i) => acc + getItemLaba(i), 0)
              const fMargin = fOmset > 0 ? Math.round((fLaba / fOmset) * 100) : 0
              return (
                <TableFooter className='bg-muted/50 font-bold border-t border-border'>
                  <TableRow>
                    <TableCell colSpan={3} className='text-right text-xs uppercase tracking-wider text-muted-foreground'>
                      {isAdmin ? 'Total:' : 'Total / Rata-rata:'}
                    </TableCell>
                    <TableCell className='text-right font-mono text-xs tabular-nums text-foreground'>
                      {formatNumber(fQty)}
                    </TableCell>
                    <TableCell className='text-right font-mono text-xs text-muted-foreground'>-</TableCell>
                    {!isAdmin && (
                      <TableCell className='text-right font-mono text-xs text-muted-foreground'>-</TableCell>
                    )}
                    <TableCell className='text-right font-mono text-xs tabular-nums text-foreground'>
                      {formatRupiah(fOmset)}
                    </TableCell>
                    {!isAdmin && (
                      <>
                        <TableCell className='text-right font-mono text-xs tabular-nums text-foreground'>
                          {formatRupiah(fModal)}
                        </TableCell>
                        <TableCell className='text-right font-mono text-xs tabular-nums text-blue-600 dark:text-blue-400'>
                          {formatRupiah(fLaba)}
                        </TableCell>
                        <TableCell className='text-center font-mono text-xs font-semibold tabular-nums text-primary'>
                          {fMargin}%
                        </TableCell>
                      </>
                    )}
                  </TableRow>
                </TableFooter>
              )
            })()}
          </Table>
        </CardContent>
      </Card>
    </TabsContent>
  )
}

interface PenjualanKategoriTabProps {
  isAdmin: boolean
  isLoading: boolean
  filteredKategoris: BarisPenjualanKategori[]
}

export function PenjualanKategoriTab({
  isAdmin,
  isLoading,
  filteredKategoris,
}: PenjualanKategoriTabProps) {
  return (
    <TabsContent value='kategori' className='space-y-4'>
      <Card className='p-0 gap-0 overflow-hidden'>
        <CardHeader className='border-b border-border bg-muted/30 px-6 py-4'>
          <CardTitle className='text-base font-bold'>
            {isAdmin ? 'Penjualan per Kategori' : 'Penjualan & Keuntungan per Kategori'}
          </CardTitle>
          <CardDescription>
            {isAdmin
              ? 'Perbandingan jumlah penjualan antar kelompok kategori makanan/minuman.'
              : 'Perbandingan total penjualan dan persen untung antar kelompok kategori makanan/minuman.'}
          </CardDescription>
        </CardHeader>
        <CardContent className='p-0'>
          <Table>
            <TableHeader className='bg-muted/50'>
              <TableRow className='border-b border-border hover:bg-transparent'>
                <TableHead className='w-12 text-center text-xs font-semibold uppercase tracking-wider text-muted-foreground'>No.</TableHead>
                <TableHead className='text-xs font-semibold uppercase tracking-wider text-muted-foreground'>Kategori Menu</TableHead>
                <TableHead className='text-center text-xs font-semibold uppercase tracking-wider text-muted-foreground'>Variasi Menu</TableHead>
                <TableHead className='text-right text-xs font-semibold uppercase tracking-wider text-muted-foreground'>Total Terjual (Qty)</TableHead>
                <TableHead className='text-right text-xs font-semibold uppercase tracking-wider text-muted-foreground'>Total Penjualan</TableHead>
                {!isAdmin && (
                  <>
                    <TableHead className='text-right text-xs font-semibold uppercase tracking-wider text-muted-foreground'>Total Modal</TableHead>
                    <TableHead className='text-right text-xs font-semibold uppercase tracking-wider text-primary'>Keuntungan</TableHead>
                    <TableHead className='text-center text-xs font-semibold uppercase tracking-wider text-muted-foreground'>Rata-rata Persen Untung</TableHead>
                  </>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={isAdmin ? 5 : 8} className='h-32 text-center text-muted-foreground'>
                    <div className='flex items-center justify-center gap-2'>
                      <Loader2 className='h-4 w-4 animate-spin' />
                      <span>Memuat data penjualan per kategori...</span>
                    </div>
                  </TableCell>
                </TableRow>
              ) : filteredKategoris.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={isAdmin ? 5 : 8} className='h-24 text-center text-muted-foreground'>
                    Tidak ada kategori yang cocok.
                  </TableCell>
                </TableRow>
              ) : (
                filteredKategoris.map((kat, idx) => (
                  <TableRow key={getKatId(kat) || idx} className='border-b border-border last:border-b-0'>
                    <TableCell className='text-center text-xs text-muted-foreground font-mono tabular-nums'>
                      {idx + 1}
                    </TableCell>
                    <TableCell className='font-semibold text-sm'>{kat.nama}</TableCell>
                    <TableCell className='text-center text-xs text-muted-foreground tabular-nums'>
                      {kat.jumlahItem !== null && kat.jumlahItem !== undefined
                        ? `${kat.jumlahItem} menu`
                        : '-'}
                    </TableCell>
                    <TableCell className='text-right font-mono font-bold tabular-nums'>
                      {formatNumber(kat.qty ?? 0)}
                    </TableCell>
                    <TableCell className='text-right font-mono font-bold text-sm tabular-nums'>
                      {formatRupiah(getKatOmset(kat))}
                    </TableCell>
                    {!isAdmin && (
                      <>
                        <TableCell className='text-right font-mono text-xs text-muted-foreground tabular-nums'>
                          {formatRupiah(getKatModal(kat))}
                        </TableCell>
                        <TableCell className='text-right font-mono font-bold text-sm text-blue-600 dark:text-blue-400 tabular-nums'>
                          {formatRupiah(getKatLaba(kat))}
                        </TableCell>
                        <TableCell className='text-center'>
                          <Badge variant='outline' className='rounded-full border border-border bg-muted px-2.5 py-0.5 font-mono text-xs font-medium text-foreground tabular-nums'>
                            {formatMargin(getKatMargin(kat))}
                          </Badge>
                        </TableCell>
                      </>
                    )}
                  </TableRow>
                ))
              )}
            </TableBody>
            {filteredKategoris.length > 0 && (() => {
              const fQty = filteredKategoris.reduce((acc, k) => acc + (k.qty || 0), 0)
              const fOmset = filteredKategoris.reduce((acc, k) => acc + getKatOmset(k), 0)
              const fModal = filteredKategoris.reduce((acc, k) => acc + getKatModal(k), 0)
              const fLaba = filteredKategoris.reduce((acc, k) => acc + getKatLaba(k), 0)
              const fMargin = fOmset > 0 ? Math.round((fLaba / fOmset) * 100) : 0
              return (
                <TableFooter className='bg-muted/50 font-bold border-t border-border'>
                  <TableRow>
                    <TableCell colSpan={3} className='text-right text-xs uppercase tracking-wider text-muted-foreground'>
                      {isAdmin ? 'Total:' : 'Total / Rata-rata:'}
                    </TableCell>
                    <TableCell className='text-right font-mono text-xs tabular-nums text-foreground'>
                      {formatNumber(fQty)}
                    </TableCell>
                    <TableCell className='text-right font-mono text-xs tabular-nums text-foreground'>
                      {formatRupiah(fOmset)}
                    </TableCell>
                    {!isAdmin && (
                      <>
                        <TableCell className='text-right font-mono text-xs tabular-nums text-foreground'>
                          {formatRupiah(fModal)}
                        </TableCell>
                        <TableCell className='text-right font-mono text-xs tabular-nums text-blue-600 dark:text-blue-400'>
                          {formatRupiah(fLaba)}
                        </TableCell>
                        <TableCell className='text-center font-mono text-xs font-semibold tabular-nums text-primary'>
                          {fMargin}%
                        </TableCell>
                      </>
                    )}
                  </TableRow>
                </TableFooter>
              )
            })()}
          </Table>
        </CardContent>
      </Card>
    </TabsContent>
  )
}
