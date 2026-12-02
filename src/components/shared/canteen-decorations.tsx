import { useId } from 'react'
import { cn } from '@/lib/utils'

type CanteenPatternVariant = 'default' | 'subtle' | 'rich'

interface CanteenPatternBackgroundProps {
  variant?: CanteenPatternVariant
  className?: string
}

const PATTERN_VARIANT_CLASSES: Record<CanteenPatternVariant, string> = {
  default: 'text-primary/[0.045] dark:text-primary/[0.035]',
  subtle: 'text-primary/[0.025] dark:text-primary/[0.02]',
  rich: 'text-primary/[0.06] dark:text-primary/[0.045]',
}

/**
 * Lapisan watermark pola doodle bertema kantin & kasir cashless.
 * Menggunakan inline SVG ringan dengan `currentColor` agar selaras dengan Light & Dark Mode
 * serta otomatis disembunyikan saat mencetak (`print:hidden`).
 */
export function CanteenPatternBackground({
  variant = 'default',
  className,
}: CanteenPatternBackgroundProps) {
  const rawId = useId()
  const patternId = `canteen-pattern-${rawId.replace(/:/g, '')}`

  return (
    <div
      aria-hidden='true'
      data-slot='canteen-pattern'
      data-variant={variant}
      className={cn(
        'pointer-events-none absolute inset-0 overflow-hidden select-none print:hidden',
        PATTERN_VARIANT_CLASSES[variant],
        className
      )}
    >
      <svg
        className='h-full w-full'
        xmlns='http://www.w3.org/2000/svg'
        focusable='false'
      >
        <defs>
          <pattern
            id={patternId}
            width='180'
            height='180'
            patternUnits='userSpaceOnUse'
          >
            {/* 1. Sendok & Garpu (kiri atas) */}
            <g
              transform='translate(18 18) rotate(-14 12 12)'
              fill='none'
              stroke='currentColor'
              strokeWidth='1.5'
              strokeLinecap='round'
              strokeLinejoin='round'
            >
              <path d='M6 3v7a2.5 2.5 0 0 0 5 0V3' />
              <path d='M8.5 3v18' />
              <path d='M17 3c1.8 0 3 1.7 3 4s-1.2 4-3 4v10' />
            </g>

            {/* 2. Kartu Tap RFID (kanan atas) */}
            <g
              transform='translate(108 16) rotate(10 14 10)'
              fill='none'
              stroke='currentColor'
              strokeWidth='1.5'
              strokeLinecap='round'
              strokeLinejoin='round'
            >
              <rect x='2' y='4' width='22' height='15' rx='3' />
              <path d='M2 9h22' />
              <path d='M16 14a3 3 0 0 0 3-3' />
              <path d='M14 14a5 5 0 0 0 5-5' />
            </g>

            {/* 3. Cangkir Minuman (tengah) */}
            <g
              transform='translate(68 68) rotate(-8 12 12)'
              fill='none'
              stroke='currentColor'
              strokeWidth='1.5'
              strokeLinecap='round'
              strokeLinejoin='round'
            >
              <path d='M6 8h11l-1.2 11a2 2 0 0 1-2 1.8H9.2a2 2 0 0 1-2-1.8L6 8Z' />
              <path d='M5 8h13' />
              <path d='M11.5 8 14 3l3 1' />
            </g>

            {/* 4. Struk Belanja (kiri bawah) */}
            <g
              transform='translate(20 118) rotate(8 12 12)'
              fill='none'
              stroke='currentColor'
              strokeWidth='1.5'
              strokeLinecap='round'
              strokeLinejoin='round'
            >
              <path d='M5 3h14v18l-2.3-1.6L14.4 21 12 19.4 9.6 21l-2.3-1.6L5 21V3Z' />
              <path d='M8.5 8h7' />
              <path d='M8.5 12h7' />
              <path d='M8.5 16h4' />
            </g>

            {/* 5. Mangkuk Hangat (kanan bawah) */}
            <g
              transform='translate(122 114) rotate(-10 12 12)'
              fill='none'
              stroke='currentColor'
              strokeWidth='1.5'
              strokeLinecap='round'
              strokeLinejoin='round'
            >
              <path d='M4 12h16a8 8 0 0 1-16 0Z' />
              <path d='M8 20h8' />
              <path d='M9 8c0-1.2 1-1.8 1-3' />
              <path d='M14 8c0-1.2 1-1.8 1-3' />
            </g>

            {/* 6. Koin Cashless (aksen kecil) */}
            <g
              transform='translate(148 66)'
              fill='none'
              stroke='currentColor'
              strokeWidth='1.4'
            >
              <circle cx='8' cy='8' r='6.5' />
              <path d='M8 5v6M6 7h4' strokeLinecap='round' />
            </g>

            {/* 7. Roti / Croissant ringan (aksen kecil kiri tengah) */}
            <g
              transform='translate(16 74) rotate(12 8 8)'
              fill='none'
              stroke='currentColor'
              strokeWidth='1.4'
              strokeLinecap='round'
              strokeLinejoin='round'
            >
              <path d='M3 12c0-4 3.5-7 8-7s8 3 8 7H3Z' />
              <path d='M8 6.5 9.5 9M13 6.5 11.5 9' />
            </g>
          </pattern>
        </defs>
        <rect width='100%' height='100%' fill={`url(#${patternId})`} />
      </svg>
    </div>
  )
}

interface CanteenTopAccentProps {
  variant?: 'line' | 'receipt'
  className?: string
}

/**
 * Strip aksen tipis bertema kasir/struk untuk header POS atau banner manajemen.
 */
export function CanteenTopAccent({
  variant = 'line',
  className,
}: CanteenTopAccentProps) {
  if (variant === 'receipt') {
    return (
      <div
        aria-hidden='true'
        data-slot='canteen-top-accent'
        className={cn(
          'pointer-events-none h-1 w-full border-b border-dashed border-primary/25 bg-gradient-to-r from-primary/15 via-primary/5 to-primary/15 select-none print:hidden',
          className
        )}
      />
    )
  }

  return (
    <div
      aria-hidden='true'
      data-slot='canteen-top-accent'
      className={cn(
        'pointer-events-none h-0.5 w-full bg-gradient-to-r from-primary/35 via-primary/10 to-transparent select-none print:hidden',
        className
      )}
    />
  )
}

export type CanteenIllustrationVariant =
  | 'empty'
  | 'receipt'
  | 'forbidden'
  | 'not-found'
  | 'error'

interface CanteenEmptyIllustrationProps {
  variant?: CanteenIllustrationVariant
  className?: string
}

/**
 * Ilustrasi SVG monokrom/duotone bertema kantin-kasir untuk empty state & halaman error.
 */
export function CanteenEmptyIllustration({
  variant = 'empty',
  className,
}: CanteenEmptyIllustrationProps) {
  return (
    <div
      aria-hidden='true'
      data-slot='canteen-illustration'
      data-variant={variant}
      className={cn(
        'pointer-events-none inline-flex h-20 w-20 items-center justify-center rounded-2xl border border-primary/15 bg-primary/[0.06] text-primary select-none print:hidden',
        className
      )}
    >
      <svg
        viewBox='0 0 64 64'
        className='h-12 w-12'
        fill='none'
        stroke='currentColor'
        strokeWidth='2'
        strokeLinecap='round'
        strokeLinejoin='round'
        focusable='false'
      >
        {variant === 'forbidden' && (
          <>
            <rect x='10' y='18' width='44' height='30' rx='5' className='opacity-85' />
            <path d='M10 27h44' />
            <circle cx='44' cy='39' r='7' fill='currentColor' fillOpacity='0.1' />
            <path d='M41 39h6M44 36v6' transform='rotate(45 44 39)' />
            <path d='M16 37h14' className='opacity-65' />
          </>
        )}

        {variant === 'not-found' && (
          <>
            <path d='M16 42h32a4 4 0 0 1-4 4H20a4 4 0 0 1-4-4Z' />
            <path d='M22 42V24a10 10 0 0 1 20 0v18' />
            <path d='M32 14v-3' />
            <circle cx='32' cy='28' r='4' fill='currentColor' fillOpacity='0.12' />
            <path d='M28 35h8' className='opacity-65' />
          </>
        )}

        {variant === 'error' && (
          <>
            <path d='M18 12h28v38l-4.5-3-4.5 3-5-3-5 3-4.5-3-4.5 3V12Z' />
            <path d='M32 22v9' />
            <circle cx='32' cy='37' r='1.5' fill='currentColor' />
          </>
        )}

        {variant === 'receipt' && (
          <>
            <path d='M18 12h28v38l-4.5-3-4.5 3-5-3-5 3-4.5-3-4.5 3V12Z' />
            <path d='M24 22h16' />
            <path d='M24 29h16' className='opacity-70' />
            <path d='M24 36h10' className='opacity-70' />
          </>
        )}

        {variant === 'empty' && (
          <>
            <path d='M12 36h40l-4 12H16l-4-12Z' fill='currentColor' fillOpacity='0.08' />
            <path d='M10 36h44' />
            <path d='M24 28V16M21 16v5a3 3 0 0 0 6 0v-5' />
            <path d='M40 16c2 0 3.5 1.8 3.5 4.2S42 24.5 40 24.5V28' />
          </>
        )}
      </svg>
    </div>
  )
}
