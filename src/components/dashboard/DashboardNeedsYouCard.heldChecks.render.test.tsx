// @vitest-environment jsdom
/**
 * The held checks' line as the Needs you card draws it (punch list #437, piece 3): the kernel's own words with the
 * check's amount drawn apart, the hold as the press and the two other doors as links. The line is the kernel's
 * (`heldChecksNeedsYou`) through the builder, so this holds the whole road from a check at the bank to a row.
 * Every name, address, check number, day and amount here is made up.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { buildNeedsYouItems, type NeedsYouInputs } from '../../lib/dashboardNeedsYou'
import type { BankCheck } from '../../lib/jobs/checkCleared'
import { heldChecksNeedsYou, heldChecksView, type HeldCheckFacts, type HeldCheckOpenBill } from '../../lib/jobs/heldCheck'
import { DashboardNeedsYouCard } from './DashboardNeedsYouCard'

vi.mock('../../lib/navClickTelemetry', () => ({ recordNavClick: vi.fn() }))
vi.mock('../../hooks/useIsMobile', () => ({ useIsMobile: () => false }))

afterEach(cleanup)

const TODAY = '2026-11-24'
const check = (over: Partial<BankCheck> = {}): BankCheck => ({ id: 'b1', amount: 7420, status: 'pending', depositedYmd: TODAY, postedYmd: null, bankDayYmd: '2026-12-02', checkNumber: '1184', failureReason: null, ...over })
const bill = (invoiceId: string, open: number): HeldCheckOpenBill => ({ invoiceId, jobId: 'j1', jobNumber: '2041', jobName: 'Okafor main house', payerKey: 'c1', payerName: 'Marisol Okafor', place: '212 Larkspur Court, Austin', sentYmd: '2026-11-02', open, liened: false })
const facts = (toHold: BankCheck[]): HeldCheckFacts => ({ holds: [], lines: [], bank: toHold, bankPayer: {}, toHold, bills: [bill('i1', 4420), bill('i2', 3000)], jobLabel: {}, lienedJobIds: [], todayYmd: TODAY })
// The builder's lists that have no default, empty: no other line is drawn here.
const itemsFor = (f: HeldCheckFacts) => buildNeedsYouItems({ role: 'assistant', teamReviewsOverdue: [], roadmapNudges: [], heldChecks: heldChecksNeedsYou(heldChecksView(f), TODAY) } as unknown as NeedsYouInputs)

describe('DashboardNeedsYouCard · a held check', () => {
  it('draws one check in its own words, with the hold as its press and its two other doors as links', () => {
    const items = itemsFor(facts([check()]))
    expect(items.map((i) => i.key)).toEqual(['held-checks'])
    const onAction = vi.fn()
    const onSecondary = vi.fn()
    render(<DashboardNeedsYouCard userId="u-1" role="assistant" items={items} onAction={onAction} onSecondary={onSecondary} />)
    const shown = document.querySelector('[data-needs-you-shown]')!
    // No marker reaches the screen, and the amount is drawn apart from the words.
    expect(shown.textContent).not.toMatch(/[⟪⟫]/)
    expect(shown.textContent).toContain('A check is at the bank.')
    expect(shown.textContent).toContain('check 1184, from Marisol Okafor. The bank says it clears Dec 2.')
    expect([...shown.querySelectorAll('[data-value="worked-out"]')].length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('button', { name: 'Hold it for these 2 bills' }))
    expect(onAction).toHaveBeenCalledWith(items[0])
    fireEvent.click(screen.getByRole('button', { name: 'See its bills ›' }))
    expect(onSecondary).toHaveBeenCalledWith(items[0], 'held-see')
    fireEvent.click(screen.getByRole('button', { name: 'It is for something else ›' }))
    expect(onSecondary).toHaveBeenCalledWith(items[0], 'held-else')
  })

  it('draws several checks as one line that opens the card', () => {
    const items = itemsFor(facts([check(), check({ id: 'b2', amount: 640, checkNumber: '2200' })]))
    const onAction = vi.fn()
    render(<DashboardNeedsYouCard userId="u-1" role="assistant" items={items} onAction={onAction} />)
    expect(document.querySelector('[data-needs-you-shown]')!.textContent).toContain('2 checks to look at')
    fireEvent.click(screen.getByRole('button', { name: 'See the checks ›' }))
    expect(onAction).toHaveBeenCalledWith(items[0])
  })
})
