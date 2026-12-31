// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { BidFlowStrip } from './BidFlowStrip'
import { deriveBidFlow, type BidFlowSource } from '../../lib/bids/bidFlow'

/**
 * The strip unfolded above a workflow tab's title draws no box of its own: the bid's card
 * already frames it (v2.4415). The Bid Board's expanded row keeps its box and its header.
 */

const BID: BidFlowSource = {
  drive_link: 'https://drive.example/folder',
  plans_link: null,
  count_tooling_link: null,
  count_tooling_plans_link: null,
  bid_value: null,
  bid_date_sent: null,
  bid_submission_link: null,
  outcome: null,
}

describe('BidFlowStrip — the full strip', () => {
  it('unfolded above a tab title it has no border, no fill and no header', () => {
    render(<BidFlowStrip variant="full" hideHeader flow={deriveBidFlow(BID)} bidLabel="ZZ Test" />)
    const strip = screen.getByRole('group', { name: /^Bid flow for ZZ Test/ })
    expect(strip.getAttribute('style')).not.toContain('dashed')
    expect(strip.style.borderWidth).toBe('0px')
    expect(strip.style.background).toBe('transparent')
    expect(strip.style.paddingTop).toBe('0px')
    expect(screen.queryByText(/Where this bid is/)).toBeNull()
    expect(screen.getByText('Plans in Drive')).toBeTruthy()
  })

  it('on the Bid Board it keeps its box and says where the bid is', () => {
    render(<BidFlowStrip variant="full" flow={deriveBidFlow(BID)} bidLabel="ZZ Test" />)
    const strip = screen.getByRole('group', { name: /^Bid flow for ZZ Test/ })
    // jsdom drops a border shorthand that holds a var(), so read the attribute as written.
    expect(strip.getAttribute('style')).toContain('1px solid var(--border)')
    expect(strip.getAttribute('style')).toContain('var(--surface)')
    expect(screen.getByText(/Where this bid is/)).toBeTruthy()
  })

  it('names the phases above the steps, and leaves them out where a tab asks (Counts, v2.9860)', () => {
    const { unmount } = render(<BidFlowStrip variant="full" hideHeader flow={deriveBidFlow(BID)} bidLabel="ZZ Test" />)
    expect(screen.getAllByText('Intake').length).toBeGreaterThan(0)
    unmount()
    render(<BidFlowStrip variant="full" hideHeader hidePhases flow={deriveBidFlow(BID)} bidLabel="ZZ Test" />)
    expect(screen.queryByText('Intake')).toBeNull()
    expect(screen.queryByText('Build')).toBeNull()
    // Every step is still there, on the first row now.
    expect(screen.getByText('Plans in Drive')).toBeTruthy()
    expect(screen.getByText('Enter fixture counts')).toBeTruthy()
  })
})

describe('BidFlowStrip — the pill beside a title', () => {
  it('stacks the ticks over the words, and lays them on one line where a tab asks (Counts, v2.9860)', () => {
    const { unmount } = render(<BidFlowStrip variant="inline" flow={deriveBidFlow(BID)} bidLabel="ZZ Test" onToggleExpanded={() => {}} />)
    expect(screen.getByRole('button', { name: /Unfold the flow strip/ }).style.flexDirection).toBe('column')
    unmount()
    render(<BidFlowStrip variant="inline" pillOneLine flow={deriveBidFlow(BID)} bidLabel="ZZ Test" onToggleExpanded={() => {}} />)
    const pill = screen.getByRole('button', { name: /Unfold the flow strip/ })
    expect(pill.style.flexDirection).toBe('row')
    // The words are the same summary either way.
    expect(pill.textContent).toContain('reading the bid')
  })
})
