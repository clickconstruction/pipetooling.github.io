// @vitest-environment jsdom
/**
 * The Checks card as a window (punch list #437, piece 3): what Needs you's line opens for more than one check. It
 * draws the same card that sits inside Money in, bare, so the window is the one frame and its heading the one label,
 * closes on its ✕, on Escape and on a press outside it, and closes by itself once no check is left. The facts are handed in; the card's own presses are held by
 * `DashboardHeldChecks.render.test.tsx`.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen } from '@testing-library/react'
import { installDomShims, renderWithProviders, settle } from '../../test/renderSmokeMocks'
import type { BankCheck } from '../../lib/jobs/checkCleared'
import type { HeldCheckFacts } from '../../lib/jobs/heldCheck'
import HeldChecksWindow from './HeldChecksWindow'

const checks = vi.hoisted(() => ({ facts: null as import('../../lib/jobs/heldCheck').HeldCheckFacts | null }))
vi.mock('../../hooks/useHeldCheckFacts', () => ({ useHeldCheckFacts: (_day: string, enabled: boolean) => ({ facts: enabled ? checks.facts : null, failure: null, retry: () => undefined }) }))
vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})

// Every check number, day and amount here is made up.
const TODAY = '2026-11-24'
const check = (id: string, amount: number, checkNumber: string): BankCheck => ({ id, amount, status: 'pending', depositedYmd: TODAY, postedYmd: null, bankDayYmd: '2026-12-02', checkNumber, failureReason: null })
const facts = (toHold: BankCheck[]): HeldCheckFacts => ({ holds: [], lines: [], bank: toHold, bankPayer: {}, toHold, bills: [], jobLabel: {}, lienedJobIds: [], todayYmd: TODAY })

beforeAll(installDomShims)
afterEach(cleanup)

describe('HeldChecksWindow', () => {
  it('draws the Checks card in a window, every check with its own press', async () => {
    checks.facts = facts([check('b1', 640, '2200'), check('b2', 1200, '2201')])
    const onClose = vi.fn()
    renderWithProviders(<HeldChecksWindow todayYmd={TODAY} role="assistant" onClose={onClose} />)
    await settle()
    const dialog = screen.getByRole('dialog', { name: 'Checks' })
    expect(dialog.querySelectorAll('[data-held-check-offer]').length).toBe(2)
    expect(dialog.querySelectorAll('[data-held-check-choose]').length).toBe(2)
    expect(onClose).not.toHaveBeenCalled()
  })

  it('is the one frame: the card inside draws no border, no padding and no second Checks label', async () => {
    checks.facts = facts([check('b1', 640, '2200'), check('b2', 1200, '2201')])
    renderWithProviders(<HeldChecksWindow todayYmd={TODAY} role="assistant" onClose={vi.fn()} />)
    await settle()
    const dialog = screen.getByRole('dialog', { name: 'Checks' })
    // The window's heading is the only place the card's name is written.
    expect(screen.getAllByRole('heading').map((h) => h.textContent)).toEqual(['Checks'])
    const card = dialog.querySelector<HTMLElement>('[data-held-checks]')!
    expect(card.dataset.heldChecks).toBe('bare')
    expect(card.style.border).toBe('')
    expect(card.style.padding).toBe('')
    expect(card.style.background).toBe('')
  })

  it('closes on its ✕, on Escape and on a press outside it', async () => {
    checks.facts = facts([check('b1', 640, '2200')])
    const onClose = vi.fn()
    renderWithProviders(<HeldChecksWindow todayYmd={TODAY} role="assistant" onClose={onClose} />)
    await settle()
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(onClose).toHaveBeenCalledTimes(1)
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(2)
    fireEvent.click(screen.getByRole('dialog', { name: 'Checks' }))
    expect(onClose).toHaveBeenCalledTimes(3)
  })

  it('closes by itself once no check is left, so it never stands empty', async () => {
    checks.facts = facts([])
    const onClose = vi.fn()
    renderWithProviders(<HeldChecksWindow todayYmd={TODAY} role="assistant" onClose={onClose} />)
    await settle()
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
