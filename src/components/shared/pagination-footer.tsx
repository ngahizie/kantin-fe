import type { ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

interface PaginationFooterProps {
  currentPage: number
  totalPages: number
  rangeStart: number
  rangeEnd: number
  totalItems: number
  totalItemsLabel?: string
  itemLabel: string
  onPageChange: (page: number) => void
  disabled?: boolean
  emptyText?: string
  summaryExtra?: ReactNode
  className?: string
}

export function PaginationFooter({
  currentPage,
  totalPages,
  rangeStart,
  rangeEnd,
  totalItems,
  totalItemsLabel,
  itemLabel,
  onPageChange,
  disabled = false,
  emptyText,
  summaryExtra,
  className,
}: PaginationFooterProps) {
  const formattedTotal = totalItemsLabel ?? String(totalItems)
  const isFirstPage = currentPage <= 1
  const isLastPage = currentPage >= totalPages

  return (
    <div
      className={cn(
        'flex flex-wrap items-center justify-between gap-2 border-t border-border bg-muted/20 px-4 py-3 text-xs font-medium text-muted-foreground',
        className
      )}
    >
      <div className='flex flex-wrap items-center gap-x-3.5 gap-y-1 tabular-nums'>
        <div>
          {totalItems === 0 && emptyText ? (
            emptyText
          ) : (
            <>
              Menampilkan{' '}
              <span className='font-semibold text-foreground'>
                {rangeStart}–{rangeEnd}
              </span>{' '}
              dari{' '}
              <span className='font-semibold text-foreground'>
                {formattedTotal}
              </span>{' '}
              {itemLabel}
            </>
          )}
        </div>
        {summaryExtra}
      </div>

      <div className='flex items-center justify-between gap-3 sm:justify-end shrink-0'>
        <span className='text-xs font-medium text-muted-foreground tabular-nums'>
          Halaman{' '}
          <span className='font-semibold text-foreground'>{currentPage}</span>{' '}
          dari{' '}
          <span className='font-semibold text-foreground'>{totalPages}</span>
        </span>
        <div className='flex items-center gap-1.5'>
          <Button
            type='button'
            variant='outline'
            size='sm'
            onClick={() => onPageChange(Math.max(1, currentPage - 1))}
            disabled={isFirstPage || disabled}
            className='h-8 gap-1 text-xs'
          >
            <ChevronLeft className='size-3.5' />
            Sebelumnya
          </Button>
          <Button
            type='button'
            variant='outline'
            size='sm'
            onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
            disabled={isLastPage || disabled}
            className='h-8 gap-1 text-xs'
          >
            Selanjutnya
            <ChevronRight className='size-3.5' />
          </Button>
        </div>
      </div>
    </div>
  )
}
