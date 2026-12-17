import { useState, type KeyboardEvent } from 'react'
import { Link } from '@tanstack/react-router'
import {
  Barcode,
  ChevronLeft,
  ChevronRight,
  Eye,
  Image as ImageIcon,
  Loader2,
  Pencil,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react'
import { TableToolbar } from '@/components/data-table'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Switch } from '@/components/ui/switch'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { formatNumber, formatRupiah, formatStokDisplay } from '@/lib/formatters'
import { katalogApi } from '../api/katalog-api'
import type { KategoriItem, MenuItem } from '../types'

const BADGE_TONE_CLASSES = {
  kategori:
    'border-border bg-muted/50 text-foreground',
  habis:
    'border-rose-200 dark:border-rose-900/60 bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300',
  menipis:
    'border-amber-200 dark:border-amber-900/60 bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300',
  aktif:
    'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300',
  nonaktif:
    'border-border bg-muted/50 text-muted-foreground',
} as const

function MenuThumbnail({ fotoUrl, nama }: { fotoUrl?: string | null; nama: string }) {
  const [failed, setFailed] = useState(false)
  if (!fotoUrl || failed) {
    return <ImageIcon className='size-5 text-muted-foreground/30' />
  }
  return (
    <img
      src={katalogApi.getImageUrl(fotoUrl)}
      alt={nama}
      className='size-full object-cover'
      onError={() => setFailed(true)}
      loading='lazy'
    />
  )
}

interface MenuTableCardProps {
  loading: boolean
  kategoriList: KategoriItem[]
  kategoriMap: Map<number, string>
  filteredMenuCount: number
  paginatedMenu: MenuItem[]
  searchQuery: string
  selectedKategoriId: string
  selectedStatus: string
  safeCurrentPage: number
  totalPages: number
  pageSize: number
  togglingId: number | null
  onSearchChange: (value: string) => void
  onSearchKeyDown: (e: KeyboardEvent<HTMLInputElement>) => void
  onKategoriChange: (value: string) => void
  onStatusChange: (value: string) => void
  onResetFilters: () => void
  onPageChange: (page: number) => void
  onToggleAktif: (item: MenuItem) => void
  onEdit: (item: MenuItem) => void
  onDelete: (item: MenuItem) => void
}

export function MenuTableCard({
  loading,
  kategoriList,
  kategoriMap,
  filteredMenuCount,
  paginatedMenu,
  searchQuery,
  selectedKategoriId,
  selectedStatus,
  safeCurrentPage,
  totalPages,
  pageSize,
  togglingId,
  onSearchChange,
  onSearchKeyDown,
  onKategoriChange,
  onStatusChange,
  onResetFilters,
  onPageChange,
  onToggleAktif,
  onEdit,
  onDelete,
}: MenuTableCardProps) {
  return (
    <Card className='gap-0 py-0 overflow-hidden'>
      <div className='p-4 border-b border-border'>
        <TableToolbar
          searchPlaceholder='Cari nama menu atau scan barcode...'
          searchValue={searchQuery}
          onSearchChange={onSearchChange}
          onSearchKeyDown={onSearchKeyDown}
          filters={[
            {
              title: 'Kategori',
              options: kategoriList.map((kat) => ({
                label: kat.nama,
                value: String(kat.id),
              })),
              selectedValues: selectedKategoriId !== 'all' ? [selectedKategoriId] : [],
              onSelect: (vals: string[]) => onKategoriChange(vals[0] || 'all'),
              isSingleSelect: true,
              triggerClassName: 'w-[175px]',
            },
            {
              title: 'Status',
              options: [
                { label: 'Hanya Aktif', value: 'active' },
                { label: 'Hanya Nonaktif', value: 'inactive' },
                { label: 'Stok Menipis', value: 'low_stock' },
              ],
              selectedValues: selectedStatus !== 'all' ? [selectedStatus] : [],
              onSelect: (vals: string[]) => onStatusChange(vals[0] || 'all'),
              isSingleSelect: true,
              showSearch: false,
              triggerClassName: 'w-[160px]',
            },
          ]}
          isFiltered={Boolean(searchQuery || selectedKategoriId !== 'all' || selectedStatus !== 'all')}
          onReset={onResetFilters}
        />
      </div>

      <CardContent className='p-0 min-h-[460px]'>
        <Table className='table-fixed w-full min-w-[1160px]'>
          <TableHeader>
            <TableRow className='bg-muted/50 hover:bg-muted/50 border-b border-border'>
              <TableHead className='w-14 text-center text-xs font-semibold text-muted-foreground uppercase tracking-wider ps-4'>No.</TableHead>
              <TableHead className='w-16 text-center text-xs font-semibold text-muted-foreground uppercase tracking-wider'>Foto</TableHead>
              <TableHead className='text-xs font-semibold text-muted-foreground uppercase tracking-wider ps-2'>Nama Menu</TableHead>
              <TableHead className='w-36 text-xs font-semibold text-muted-foreground uppercase tracking-wider'>Kategori</TableHead>
              <TableHead className='w-32 text-right text-xs font-semibold text-muted-foreground uppercase tracking-wider'>Harga Jual</TableHead>
              <TableHead className='w-28 text-center text-xs font-semibold text-muted-foreground uppercase tracking-wider'>Stok Berjalan</TableHead>
              <TableHead className='w-24 text-center text-xs font-semibold text-muted-foreground uppercase tracking-wider'>Satuan</TableHead>
              <TableHead className='w-24 text-center text-xs font-semibold text-muted-foreground uppercase tracking-wider'>Stok Min.</TableHead>
              <TableHead className='w-24 text-center text-xs font-semibold text-muted-foreground uppercase tracking-wider'>Status</TableHead>
              <TableHead className='w-48 text-right text-xs font-semibold text-muted-foreground uppercase tracking-wider pe-6'>Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow className='hover:bg-transparent border-b-0'>
                <TableCell colSpan={10} className='h-[420px] text-center text-muted-foreground px-6'>
                  <div className='flex flex-col items-center justify-center gap-2'>
                    <Loader2 className='size-6 animate-spin text-muted-foreground' />
                    <span className='text-xs'>Memuat data katalog menu...</span>
                  </div>
                </TableCell>
              </TableRow>
            ) : filteredMenuCount === 0 ? (
              <TableRow className='hover:bg-transparent border-b-0'>
                <TableCell colSpan={10} className='h-[420px] text-center text-muted-foreground px-6'>
                  <div className='flex flex-col items-center justify-center gap-1.5'>
                    <UtensilsCrossed className='size-8 text-muted-foreground/40' />
                    <p className='font-semibold text-foreground'>Tidak ada menu ditemukan</p>
                    <p className='text-xs text-muted-foreground'>
                      {searchQuery || selectedKategoriId !== 'all' || selectedStatus !== 'all'
                        ? 'Coba gunakan kata kunci atau atur ulang filter pencarian lainnya'
                        : 'Mulai dengan menambahkan menu baru ke katalog'}
                    </p>
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              paginatedMenu.map((item, idx) => {
                const kategoriNama =
                  kategoriMap.get(item.kategoriId || 0) || 'Tanpa Kategori'
                const isStokMenipis = item.stokBerjalan <= (item.stokMinimum || 0)
                const isHabis = item.stokBerjalan <= 0

                return (
                  <TableRow
                    key={item.id}
                    className='hover:bg-muted/30 border-b border-border last:border-b-0 transition-colors'
                  >
                    <TableCell className='text-center font-mono text-xs text-muted-foreground tabular-nums py-3.5 ps-4'>
                      {(safeCurrentPage - 1) * pageSize + idx + 1}
                    </TableCell>
                    <TableCell className='text-center py-3.5'>
                      <div className='size-11 rounded-xl border border-border bg-muted/40 overflow-hidden flex items-center justify-center mx-auto shrink-0'>
                        <MenuThumbnail fotoUrl={item.fotoUrl} nama={item.nama} />
                      </div>
                    </TableCell>

                    <TableCell className='py-3.5 ps-2 overflow-hidden'>
                      <Link
                        to='/menu/$menuId'
                        params={{ menuId: String(item.id) }}
                        className='font-semibold text-foreground text-sm truncate hover:underline block'
                        title={item.nama}
                      >
                        {item.nama}
                      </Link>
                      {item.kodeBarcode && (
                        <div className='mt-0.5 flex min-w-0 items-center gap-1 text-[11px] text-muted-foreground font-mono tabular-nums'>
                          <Barcode className='size-3 shrink-0 opacity-70' />
                          <span className='truncate' title={item.kodeBarcode}>
                            {item.kodeBarcode}
                          </span>
                        </div>
                      )}
                    </TableCell>

                    <TableCell className='py-3.5 overflow-hidden'>
                      <Badge
                        variant='outline'
                        title={kategoriNama}
                        className={`max-w-full overflow-hidden rounded-full font-medium text-xs px-2.5 py-0.5 ${BADGE_TONE_CLASSES.kategori}`}
                      >
                        <span className='truncate'>{kategoriNama}</span>
                      </Badge>
                    </TableCell>

                    <TableCell className='text-right font-semibold text-foreground py-3.5 tabular-nums text-sm'>
                      {formatRupiah(item.hargaJual)}
                    </TableCell>

                    <TableCell className='text-center py-3.5'>
                      <div className='flex flex-col items-center gap-0.5'>
                        <span
                          className={`font-semibold text-sm tabular-nums ${
                            isHabis
                              ? 'text-rose-600 dark:text-rose-400 font-bold'
                              : isStokMenipis
                              ? 'text-amber-600 dark:text-amber-400 font-bold'
                              : 'text-foreground'
                          }`}
                        >
                          {formatStokDisplay(item.stokBerjalan)}
                        </span>
                        {isHabis ? (
                          <Badge
                            variant='outline'
                            className={`rounded-full text-[10px] px-2 py-0 font-medium uppercase tracking-wide ${BADGE_TONE_CLASSES.habis}`}
                          >
                            Habis
                          </Badge>
                        ) : isStokMenipis ? (
                          <Badge
                            variant='outline'
                            className={`rounded-full text-[10px] px-2 py-0 font-medium uppercase tracking-wide ${BADGE_TONE_CLASSES.menipis}`}
                          >
                            Menipis
                          </Badge>
                        ) : null}
                      </div>
                    </TableCell>

                    <TableCell className='text-center text-xs font-semibold text-muted-foreground uppercase py-3.5'>
                      {item.satuan || 'PCS'}
                    </TableCell>

                    <TableCell className='text-center text-xs text-muted-foreground py-3.5 tabular-nums'>
                      {formatNumber(item.stokMinimum)}
                    </TableCell>

                    <TableCell className='text-center py-3.5'>
                      {item.aktif ? (
                        <Badge
                          variant='outline'
                          className={`rounded-full text-xs font-medium px-2.5 py-0.5 ${BADGE_TONE_CLASSES.aktif}`}
                        >
                          Aktif
                        </Badge>
                      ) : (
                        <Badge
                          variant='outline'
                          className={`rounded-full text-xs font-medium px-2.5 py-0.5 ${BADGE_TONE_CLASSES.nonaktif}`}
                        >
                          Nonaktif
                        </Badge>
                      )}
                    </TableCell>

                    <TableCell className='text-right py-3.5 pe-6'>
                      <div className='flex items-center justify-end gap-1.5'>
                        <Switch
                          checked={item.aktif}
                          disabled={togglingId === item.id}
                          onCheckedChange={() => onToggleAktif(item)}
                          aria-label={item.aktif ? `Nonaktifkan ${item.nama}` : `Aktifkan ${item.nama}`}
                          title={item.aktif ? 'Nonaktifkan Menu' : 'Aktifkan Menu'}
                          className='me-1 border border-slate-300 dark:border-slate-700 data-[state=checked]:border-emerald-600 data-[state=checked]:bg-emerald-600 dark:data-[state=checked]:border-emerald-500 dark:data-[state=checked]:bg-emerald-500 data-[state=unchecked]:bg-slate-200 dark:data-[state=unchecked]:bg-slate-700 [&_[data-slot=switch-thumb]]:bg-white dark:[&_[data-slot=switch-thumb]]:bg-white'
                        />
                        <Button
                          variant='ghost'
                          size='icon'
                          className='size-8 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted'
                          asChild
                          title='Lihat Detail'
                        >
                          <Link
                            to='/menu/$menuId'
                            params={{ menuId: String(item.id) }}
                          >
                            <Eye className='size-4' />
                          </Link>
                        </Button>
                        <Button
                          variant='ghost'
                          size='icon'
                          className='size-8 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted'
                          onClick={() => onEdit(item)}
                          title='Ubah Menu'
                        >
                          <Pencil className='size-4' />
                        </Button>
                        <Button
                          variant='ghost'
                          size='icon'
                          className='size-8 rounded-lg text-muted-foreground hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40'
                          onClick={() => onDelete(item)}
                          title='Hapus Menu'
                        >
                          <Trash2 className='size-4' />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </CardContent>

      {!loading && (
        <div className='p-4 border-t border-border flex flex-wrap items-center justify-between gap-2'>
          <div className='text-xs font-medium text-muted-foreground tabular-nums'>
            {filteredMenuCount === 0 ? (
              'Menampilkan 0 menu'
            ) : (
              <>
                Menampilkan{' '}
                <span className='font-semibold text-foreground'>
                  {(safeCurrentPage - 1) * pageSize + 1}–
                  {Math.min(safeCurrentPage * pageSize, filteredMenuCount)}
                </span>{' '}
                dari{' '}
                <span className='font-semibold text-foreground'>{filteredMenuCount}</span>{' '}
                menu
              </>
            )}
          </div>
          <div className='flex items-center gap-3'>
            <span className='text-xs font-medium text-muted-foreground tabular-nums'>
              Halaman <span className='font-semibold text-foreground'>{safeCurrentPage}</span> dari{' '}
              <span className='font-semibold text-foreground'>{totalPages}</span>
            </span>
            <div className='flex items-center gap-1.5'>
              <Button
                variant='outline'
                size='sm'
                onClick={() => onPageChange(Math.max(1, safeCurrentPage - 1))}
                disabled={safeCurrentPage === 1}
                className='gap-1 h-8 text-xs'
              >
                <ChevronLeft className='size-3.5' />
                Sebelumnya
              </Button>
              <Button
                variant='outline'
                size='sm'
                onClick={() => onPageChange(Math.min(totalPages, safeCurrentPage + 1))}
                disabled={safeCurrentPage === totalPages}
                className='gap-1 h-8 text-xs'
              >
                Selanjutnya
                <ChevronRight className='size-3.5' />
              </Button>
            </div>
          </div>
        </div>
      )}
    </Card>
  )
}
