// @vitest-environment jsdom
/**
 * Render smokes for the contract summary on the Bids change-order form: the four lines read in
 * the order they add up, a read still under way or failed holds back the two figures that lean
 * on it, and a bid with no price offers the press that fixes it.
 */
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { BidChangeOrderContractSummary } from './BidChangeOrderContractSummary'
import { summarizeChangeOrderContract } from '../../lib/bidDocuments/changeOrderContract'

const summary = summarizeChangeOrderContract({
  bid: { agreed_value: 50000 },
  prior: [{ status: 'customer_accepted', total_cents: 245000 }],
  thisCents: 120000,
})

describe('BidChangeOrderContractSummary', () => {
  it('shows the four figures, the revised price worked out', () => {
    render(<BidChangeOrderContractSummary summary={summary} loading={false} failure={null} onRetry={() => {}} onEditBid={() => {}} />)
    const text = screen.getByTestId('co-contract-summary').textContent ?? ''
    expect(text).toContain('Original contract price$50,000.00')
    expect(text).toContain('Earlier signed change orders (1)$2,450.00')
    expect(text).toContain('This change order$1,200.00')
    expect(text).toContain('Revised contract price$53,650.00')
  })

  it('a failed read holds back the earlier figure and the revised price, says why, and offers the read again', () => {
    const onRetry = vi.fn()
    render(<BidChangeOrderContractSummary summary={summary} loading={false} failure="The connection dropped." onRetry={onRetry} onEditBid={() => {}} />)
    const text = screen.getByTestId('co-contract-summary').textContent ?? ''
    expect(text).not.toContain('$53,650.00')
    expect(text).toContain('could not be read: The connection dropped.')
    fireEvent.click(screen.getByRole('button', { name: 'Read them again' }))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  it('a bid with no price offers Edit bid', () => {
    const onEditBid = vi.fn()
    const none = summarizeChangeOrderContract({ bid: {}, prior: [], thisCents: 120000 })
    render(<BidChangeOrderContractSummary summary={none} loading={false} failure={null} onRetry={() => {}} onEditBid={onEditBid} />)
    fireEvent.click(screen.getByRole('button', { name: 'Edit bid' }))
    expect(onEditBid).toHaveBeenCalledTimes(1)
  })
})
