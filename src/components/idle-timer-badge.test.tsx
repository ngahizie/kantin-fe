import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { render } from 'vitest-browser-react'
import { useIdleDialogStore } from '@/stores/use-idle-dialog-store'
import { IdleTimerBadge } from './idle-timer-badge'

describe('IdleTimerBadge & useIdleDialogStore remainingSeconds', () => {
  beforeEach(() => {
    useIdleDialogStore.getState().setRemainingSeconds(null)
  })

  afterEach(() => {
    useIdleDialogStore.getState().setRemainingSeconds(null)
  })

  it('tidak merender badge saat remainingSeconds bernilai null', async () => {
    const screen = await render(<IdleTimerBadge />)
    expect(screen.container.querySelector('[data-testid="idle-session-timer"]')).toBeNull()
  })

  it('memformat sisa waktu ke MM:SS dan menandai status peringatan saat <= 60 detik', async () => {
    useIdleDialogStore.getState().setRemainingSeconds(900)
    const screen = await render(<IdleTimerBadge />)

    const badge = screen.getByTestId('idle-session-timer')
    await expect.element(badge).toBeInTheDocument()
    await expect.element(badge).toHaveTextContent('15:00')
    await expect.element(badge).toHaveAttribute('title', 'Sisa waktu sesi')
    await expect.element(badge).toHaveAttribute('aria-label', 'Sisa waktu sesi 15:00')
    expect(badge.element().className).not.toContain('text-amber-600')

    useIdleDialogStore.getState().setRemainingSeconds(45)
    await expect.element(badge).toHaveTextContent('00:45')
    await expect
      .element(badge)
      .toHaveAttribute('aria-label', 'Peringatan: sisa waktu sesi 00:45')
    expect(badge.element().className).toContain('text-amber-600')
  })

  it('setRemainingSeconds bersifat idempoten ketika nilai tidak berubah', () => {
    useIdleDialogStore.getState().setRemainingSeconds(120)
    const stateBefore = useIdleDialogStore.getState()

    useIdleDialogStore.getState().setRemainingSeconds(120)
    const stateAfter = useIdleDialogStore.getState()

    expect(stateAfter).toBe(stateBefore)

    useIdleDialogStore.getState().setRemainingSeconds(119)
    expect(useIdleDialogStore.getState()).not.toBe(stateBefore)
    expect(useIdleDialogStore.getState().remainingSeconds).toBe(119)
  })
})
