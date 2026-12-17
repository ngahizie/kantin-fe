import { AlertTriangle, CheckCircle2, EyeOff, UtensilsCrossed } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

const SUMMARY_ICON_CLASSES = {
  sky: 'border border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-900/60 dark:bg-sky-950/40 dark:text-sky-300',
  emerald:
    'border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300',
  amber:
    'border border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300',
  slate:
    'border border-border bg-muted/50 text-muted-foreground',
} as const

interface MenuStats {
  total: number
  aktif: number
  nonaktif: number
  stokMenipis: number
}

interface MenuSummaryCardsProps {
  stats: MenuStats
}

export function MenuSummaryCards({ stats }: MenuSummaryCardsProps) {
  return (
    <div className='grid grid-cols-2 gap-4 lg:grid-cols-4'>
      <Card>
        <CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2 gap-2'>
          <CardTitle className='text-sm font-medium text-muted-foreground min-w-0 truncate'>
            Total Menu
          </CardTitle>
          <div className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${SUMMARY_ICON_CLASSES.sky}`}>
            <UtensilsCrossed className='size-4' />
          </div>
        </CardHeader>
        <CardContent>
          <div className='text-2xl font-bold tracking-tight text-foreground tabular-nums'>
            {stats.total}
          </div>
          <div className='flex items-center gap-1.5 text-xs text-muted-foreground mt-1'>
            <span className='font-semibold text-sky-600 dark:text-sky-400'>
              Katalog
            </span>
            <span>• Terdaftar di sistem</span>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2 gap-2'>
          <CardTitle className='text-sm font-medium text-muted-foreground min-w-0 truncate'>
            Menu Aktif
          </CardTitle>
          <div className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${SUMMARY_ICON_CLASSES.emerald}`}>
            <CheckCircle2 className='size-4' />
          </div>
        </CardHeader>
        <CardContent>
          <div className='text-2xl font-bold tracking-tight text-foreground tabular-nums'>
            {stats.aktif}
          </div>
          <div className='flex items-center gap-1.5 text-xs text-muted-foreground mt-1'>
            <span className='font-semibold text-emerald-600 dark:text-emerald-400'>
              Tersedia
            </span>
            <span>• Tampil di kasir POS</span>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2 gap-2'>
          <CardTitle className='text-sm font-medium text-muted-foreground min-w-0 truncate'>
            Stok Menipis / Habis
          </CardTitle>
          <div
            className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${
              stats.stokMenipis === 0
                ? SUMMARY_ICON_CLASSES.emerald
                : SUMMARY_ICON_CLASSES.amber
            }`}
          >
            <AlertTriangle className='size-4' />
          </div>
        </CardHeader>
        <CardContent>
          <div className='text-2xl font-bold tracking-tight text-foreground tabular-nums'>
            {stats.stokMenipis}
          </div>
          <div className='flex items-center gap-1.5 text-xs text-muted-foreground mt-1'>
            <span
              className={`font-semibold ${
                stats.stokMenipis === 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-amber-600 dark:text-amber-400'
              }`}
            >
              {stats.stokMenipis === 0 ? 'Aman' : 'Perlu Restock'}
            </span>
            <span>
              • {stats.stokMenipis === 0 ? 'Semua stok di atas minimum' : 'Segera tambah stok'}
            </span>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2 gap-2'>
          <CardTitle className='text-sm font-medium text-muted-foreground min-w-0 truncate'>
            Menu Nonaktif
          </CardTitle>
          <div className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${SUMMARY_ICON_CLASSES.slate}`}>
            <EyeOff className='size-4' />
          </div>
        </CardHeader>
        <CardContent>
          <div className='text-2xl font-bold tracking-tight text-foreground tabular-nums'>
            {stats.nonaktif}
          </div>
          <div className='flex items-center gap-1.5 text-xs text-muted-foreground mt-1'>
            <span className='font-semibold text-muted-foreground'>
              Arsip
            </span>
            <span>• Disembunyikan dari POS</span>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
