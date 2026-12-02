import { describe, expect, it } from 'vitest'
import { render } from 'vitest-browser-react'
import {
  CanteenEmptyIllustration,
  CanteenPatternBackground,
  CanteenTopAccent,
  type CanteenIllustrationVariant,
} from './canteen-decorations'

describe('CanteenDecorations', () => {
  it('merender CanteenPatternBackground dengan aria-hidden, pointer-events-none, print:hidden, dan varian opacity yang tepat', async () => {
    const screen = await render(
      <>
        <CanteenPatternBackground variant='default' />
        <CanteenPatternBackground variant='subtle' />
        <CanteenPatternBackground variant='rich' />
      </>
    )

    const patterns = Array.from(
      screen.container.querySelectorAll('[data-slot="canteen-pattern"]')
    )
    expect(patterns).toHaveLength(3)

    patterns.forEach((el) => {
      expect(el.getAttribute('aria-hidden')).toBe('true')
      expect(el.className).toContain('pointer-events-none')
      expect(el.className).toContain('print:hidden')
    })

    expect(patterns[0]?.getAttribute('data-variant')).toBe('default')
    expect(patterns[1]?.getAttribute('data-variant')).toBe('subtle')
    expect(patterns[2]?.getAttribute('data-variant')).toBe('rich')

    // Pastikan setiap SVG pattern memakai id unik agar tidak bentrok
    const patternIds = patterns.map((el) =>
      el.querySelector('pattern')?.getAttribute('id')
    )
    expect(new Set(patternIds).size).toBe(3)
  })

  it('merender CanteenTopAccent untuk varian line dan receipt tanpa mengganggu interaksi', async () => {
    const screen = await render(
      <>
        <CanteenTopAccent variant='line' />
        <CanteenTopAccent variant='receipt' />
      </>
    )

    const accents = Array.from(
      screen.container.querySelectorAll('[data-slot="canteen-top-accent"]')
    )
    expect(accents).toHaveLength(2)
    expect(accents[0]?.getAttribute('aria-hidden')).toBe('true')
    expect(accents[1]?.className).toContain('border-dashed')
    expect(accents[1]?.className).toContain('print:hidden')
  })

  it('merender CanteenEmptyIllustration untuk semua varian dengan aman', async () => {
    const variants: CanteenIllustrationVariant[] = [
      'empty',
      'receipt',
      'forbidden',
      'not-found',
      'error',
    ]

    const screen = await render(
      <>
        {variants.map((variant) => (
          <CanteenEmptyIllustration key={variant} variant={variant} />
        ))}
      </>
    )

    const items = Array.from(
      screen.container.querySelectorAll('[data-slot="canteen-illustration"]')
    )
    expect(items).toHaveLength(variants.length)
    items.forEach((el, idx) => {
      expect(el.getAttribute('aria-hidden')).toBe('true')
      expect(el.getAttribute('data-variant')).toBe(variants[idx])
      expect(el.querySelector('svg')).not.toBeNull()
    })
  })
})
