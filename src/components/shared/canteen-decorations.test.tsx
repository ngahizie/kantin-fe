import { describe, expect, it } from 'vitest'
import { render } from 'vitest-browser-react'
import {
  CanteenPatternBackground,
  CanteenTopAccent,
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
    expect(patterns[0]?.className).toContain('text-primary/[0.18]')
    expect(patterns[1]?.getAttribute('data-variant')).toBe('subtle')
    expect(patterns[1]?.className).toContain('text-primary/[0.12]')
    expect(patterns[2]?.getAttribute('data-variant')).toBe('rich')
    expect(patterns[2]?.className).toContain('text-primary/[0.24]')

    expect(patterns[0]?.querySelector('pattern')?.getAttribute('width')).toBe('140')
    expect(patterns[0]?.querySelector('pattern')?.getAttribute('height')).toBe('140')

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
})
