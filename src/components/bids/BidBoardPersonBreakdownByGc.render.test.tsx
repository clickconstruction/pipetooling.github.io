// @vitest-environment jsdom
/**
 * Render smoke for a breakdown's GC block (punch list #509, PR 3): the busiest GCs, the row that adds the rest
 * up and opens them, a phone's shorter table, and a GC's press. The fold's counting is the kernel's own test.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { BidBoardPersonBreakdownByGc } from './BidBoardPersonBreakdownByGc'
import { buildPulsePersonBreakdown } from '../../lib/bids/pulsePersonBreakdown'
import type { BidWithBuilder } from '../../types/bidWithBuilder'

afterEach(() => cleanup())

// Every name and figure here is made up. GC n holds n of Avery's bids: the first won, the rest waiting.
// Blake holds one lost bid with each GC.
const BIDS: BidWithBuilder[] = []
for (let n = 1; n <= 8; n++) {
  const customers = { id: `c-${n}`, name: `GC ${n}` }
  const row = (id: string, outcome: string | null, estimator_id: string) =>
    ({ id, project_name: id, bid_date_sent: '2026-12-01', bid_value: 10_000, outcome, estimator_id, account_manager_id: null, customers, bids_gc_builders: null }) as unknown as BidWithBuilder
  for (let k = 0; k < n; k++) BIDS.push(row(`m-${n}-${k}`, k === 0 ? 'won' : null, 'u-avery'))
  BIDS.push(row(`o-${n}`, 'lost', 'u-blake'))
}
const breakdown = buildPulsePersonBreakdown({ bids: BIDS, userId: 'u-avery', role: 'both', todayYmd: '2026-12-08', currentWeekStart: '2026-12-06', windowWeeks: 26 })
const cells = (row: Element | null) => within(row as HTMLElement).getAllByRole('cell').map((c) => c.textContent)
const gcRows = () => [...document.querySelectorAll('[data-breakdown-gc]')].map((r) => r.getAttribute('data-breakdown-gc'))

describe('a breakdown’s GC block', () => {
  it('lists the busiest GCs, adds the rest up in one row and opens them under it', () => {
    const onList = vi.fn()
    render(<BidBoardPersonBreakdownByGc breakdown={breakdown} name="Avery" compact={false} onList={onList} />)
    expect(gcRows()).toEqual(['c:c-8', 'c:c-7', 'c:c-6', 'c:c-5', 'c:c-4'])
    expect(cells(document.querySelector('[data-breakdown-gc="c:c-8"]'))).toEqual(['GC 8›', '8', '1', '0', '7', '100% *', '50% *'])
    // Finding 1075: the company's rate carries the star too. With GC 8 the company has two marked bids, one won.
    // Three GCs past the five: 3 + 2 + 1 bids, three of them won and none lost.
    const rest = document.querySelector('[data-breakdown-gc-rest]')
    expect(cells(rest)).toEqual(['3 more GCs▸', '6', '3', '0', '3', '100% *', '50%'])
    // Over the three GCs the company has six marked bids, so its rate there carries no star.
    const more = screen.getByRole('button', { name: '3 more GCs' })
    expect(more.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(more)
    expect(more.getAttribute('aria-expanded')).toBe('true')
    expect(gcRows()).toEqual(['c:c-8', 'c:c-7', 'c:c-6', 'c:c-5', 'c:c-4', 'c:c-3', 'c:c-2', 'c:c-1'])
    // The opened rows sit under the row that adds them up.
    const order = [...document.querySelectorAll('tbody tr')].map((r) => r.getAttribute('data-breakdown-gc') ?? 'rest')
    expect(order.slice(4, 7)).toEqual(['c:c-4', 'rest', 'c:c-3'])
    fireEvent.click(more)
    expect(gcRows()).toHaveLength(5)

    // A GC lists Avery's bids with it, the newest first, and never Blake's.
    fireEvent.click(screen.getByRole('button', { name: 'GC 7' }))
    expect(onList).toHaveBeenCalledWith({ label: 'GC 7', bidIds: breakdown.gcs[1]?.bidIds })
    expect(breakdown.gcs[1]?.bidIds).toHaveLength(7)
    expect(screen.getByText('Won by count, among marked bids. A rate with * has under 5 marked bids. A dash means none is marked yet.')).toBeTruthy()
  })

  it('leaves the three counts out on a phone and makes each press 44 px', () => {
    render(<BidBoardPersonBreakdownByGc breakdown={breakdown} name="Avery" compact onList={() => {}} />)
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['GC', 'Sent', 'Avery', 'Company'])
    expect(cells(document.querySelector('[data-breakdown-gc="c:c-8"]'))).toEqual(['GC 8›', '8', '100% *', '50% *'])
    expect(screen.getAllByRole('button').every((b) => b.style.minHeight === '44px')).toBe(true)
  })

  it('names a cell with nothing marked for a screen reader', () => {
    const waiting = buildPulsePersonBreakdown({
      bids: BIDS.filter((b) => b.outcome == null),
      userId: 'u-avery',
      role: 'both',
      todayYmd: '2026-12-08',
      currentWeekStart: '2026-12-06',
      windowWeeks: 26,
    })
    render(<BidBoardPersonBreakdownByGc breakdown={waiting} name="Avery" compact={false} onList={() => {}} />)
    const row = document.querySelector('[data-breakdown-gc="c:c-8"]')
    expect(cells(row)).toEqual(['GC 8›', '7', '0', '0', '7', '—', '—'])
    expect(within(row as HTMLElement).getAllByLabelText('None marked')).toHaveLength(2)
    // Finding 1075: the screen says what the dash means, for an eye as well as an ear.
    expect(screen.getByText(/A dash means none is marked yet\./)).toBeTruthy()
  })
})
