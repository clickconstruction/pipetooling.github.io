// @vitest-environment jsdom
/**
 * Render smoke for a breakdown's weeks (punch list #509, PR 3): one bar a week, a week with a bid as a press
 * that lists its bids, a phone's wider bars in their own box, and the empty words. The bars' figures are the
 * words kernel's own test.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { BidBoardPersonBreakdownWeeks } from './BidBoardPersonBreakdownWeeks'
import { buildPulsePersonBreakdown } from '../../lib/bids/pulsePersonBreakdown'
import type { BidWithBuilder } from '../../types/bidWithBuilder'

afterEach(() => cleanup())

// Every name and figure here is made up.
const bid = (id: string, value: number, outcome: string | null, sent: string) =>
  ({ id, project_name: id, bid_date_sent: sent, bid_value: value, outcome, estimator_id: 'u-avery', account_manager_id: null, customers: null, bids_gc_builders: null }) as unknown as BidWithBuilder
const read = (bids: BidWithBuilder[]) =>
  buildPulsePersonBreakdown({ bids, userId: 'u-avery', role: 'both', todayYmd: '2026-12-08', currentWeekStart: '2026-12-06', windowWeeks: 26 })
const BIDS = [bid('won', 300_000, 'won', '2026-11-02'), bid('lost', 100_000, 'lost', '2026-11-03'), bid('wait', 50_000, null, '2026-12-07')]
const week = (start: string) => document.querySelector(`[data-breakdown-week="${start}"]`) as HTMLElement

describe('a breakdown’s weeks', () => {
  it('draws a bar a week, stacks it by outcome and lists a week’s bids on a press', () => {
    const onList = vi.fn()
    render(<BidBoardPersonBreakdownWeeks breakdown={read(BIDS)} windowWeeks={26} compact={false} onList={onList} />)
    expect(screen.getByRole('heading', { name: 'The weeks' })).toBeTruthy()
    expect(screen.getByText('Dollars sent each week, the last 26. Press a week to list its bids.')).toBeTruthy()
    expect(document.querySelectorAll('[data-breakdown-week]')).toHaveLength(26)
    // Two weeks hold a bid, and only those are presses.
    expect(screen.getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Week of Nov 1: 2 bids, $400,000.00 sent', 'Week of Dec 6: 1 bid, $50,000.00 sent'])
    expect(week('2026-06-14').tagName).toBe('DIV')
    expect(week('2026-06-14').getAttribute('title')).toBe('Week of Jun 14: no bid sent')
    // Won on top of lost, by their dollars.
    expect([...week('2026-11-01').querySelectorAll('[data-week-part]')].map((p) => [p.getAttribute('data-week-part'), (p as HTMLElement).style.flexGrow])).toEqual([
      ['won', '0.75'],
      ['lost', '0.25'],
    ])
    fireEvent.click(week('2026-11-01'))
    expect(onList).toHaveBeenCalledWith({ label: 'Week of Nov 1', bidIds: ['lost', 'won'] })
    expect(screen.getByText('Jun 14')).toBeTruthy()
    expect(screen.getByText('This week')).toBeTruthy()
    expect(['Won', 'Waiting', 'Lost'].every((k) => screen.getByText(k))).toBe(true)
    // On a desk the bars share the column and nothing scrolls.
    expect((document.querySelector('[data-breakdown-weeks-box]') as HTMLElement).style.overflowX).toBe('')
  })

  it('gives a phone bars 44 px wide in a box that scrolls by itself', () => {
    render(<BidBoardPersonBreakdownWeeks breakdown={read(BIDS)} windowWeeks={26} compact onList={() => {}} />)
    expect(week('2026-11-01').style.flexBasis).toBe('44px')
    expect(week('2026-06-14').style.flexBasis).toBe('44px')
    expect((document.querySelector('[data-breakdown-weeks-box]') as HTMLElement).style.overflowX).toBe('auto')
  })

  it('says so when every bid is older than the window', () => {
    render(<BidBoardPersonBreakdownWeeks breakdown={read([bid('old', 200_000, null, '2026-05-20')])} windowWeeks={26} compact={false} onList={() => {}} />)
    const empty = document.querySelector('[data-empty-state]') as HTMLElement
    expect(empty.textContent).toBe('No bid was sent in the last 26 weeks, in this view. The bids above are older.')
    expect(document.querySelectorAll('[data-breakdown-week]')).toHaveLength(0)
  })
})
