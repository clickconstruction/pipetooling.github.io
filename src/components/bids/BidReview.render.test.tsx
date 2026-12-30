// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, within } from '@testing-library/react'
import type { ReviewBid } from '../../lib/bids/bidVisibility'
import { BidDecisions, ReviewActions } from './BidReview'

const auth = vi.hoisted(() => ({ user: { id: 'estimator' }, role: 'estimator', readOnly: false }))
vi.mock('../../hooks/useAuth', () => ({ useOptionalAuth: () => auth }))
vi.mock('../../lib/supabase', () => ({ supabase: {} }))

const active: ReviewBid = {
  id: 'sample',
  project_name: 'Sample Lane',
  bid_number: '1',
  estimator_id: 'estimator',
  development_id: null,
  account_manager_id: null,
  bid_date_sent: null,
  outcome: null,
  working_board_archived_at: null,
  updated_at: null,
  created_at: null,
}
const parked = { ...active, bid_review: { revisit: '2027-02-01', reason: 'Waiting for plans' } }
const archived = { ...active, working_board_archived_at: '2026-12-29T18:00:00Z' }

function table(bid: ReviewBid) {
  const { container } = render(
    <BidDecisions reload={vi.fn()} hasReviews={false}>
      <table><tbody><tr>
        <td><ReviewActions bid={bid} part="details" /></td>
        <td><ReviewActions bid={bid} part="controls" /></td>
      </tr></tbody></table>
    </BidDecisions>,
  )
  const cells = container.querySelectorAll('td')
  return { project: within(cells[0]!), due: within(cells[1]!) }
}

afterEach(() => {
  cleanup()
  auth.readOnly = false
})

describe('Classic bid review placement', () => {
  it.each([
    { bid: { ...active, bid_date_sent: '2026-12-01' }, names: ['Park', 'Archive bid'] },
    { bid: { ...parked, bid_date_sent: '2026-12-01' }, names: ['Reactivate', 'Extend', 'Archive bid'] },
    { bid: { ...archived, bid_date_sent: '2026-12-01' }, names: ['Restore'] },
    { bid: active, names: ['Park', 'Archive bid'] },
    { bid: parked, names: ['Reactivate', 'Extend', 'Archive bid'] },
    { bid: archived, names: ['Restore'] },
  ])('keeps the details separate from $names', ({ bid, names }) => {
    const { project, due } = table(bid)
    expect(project.getByText(/Last activity/)).toBeTruthy()
    expect(project.queryAllByRole('button')).toHaveLength(0)
    expect(due.queryByText(/Last activity/)).toBeNull()
    expect(due.getAllByRole('button')).toHaveLength(names.length)
    for (const name of names) expect(due.getByRole('button', { name })).toBeTruthy()
    if (bid === parked) expect(project.getByText('Waiting for plans')).toBeTruthy()
  })
  it('keeps read-only details visible without offering a decision', () => {
    auth.readOnly = true
    const { project, due } = table(active)
    expect(project.getByText(/Last activity/)).toBeTruthy()
    expect(due.queryAllByRole('button')).toHaveLength(0)
  })
  it('keeps the details and controls together on cards', () => {
    const card = render(
      <BidDecisions reload={vi.fn()} hasReviews={false}>
        <ReviewActions bid={active} />
      </BidDecisions>,
    )
    expect(card.getByText(/Last activity/)).toBeTruthy()
    expect(card.getByRole('button', { name: 'Park' })).toBeTruthy()
    expect(card.getByRole('button', { name: 'Archive bid' })).toBeTruthy()
  })
})
