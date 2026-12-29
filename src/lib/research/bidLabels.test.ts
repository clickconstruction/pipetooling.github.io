import { expect, it } from 'vitest'
import { buildHistory } from './plumbingHistory'
import { boardWins } from './boardPermitShare'
import { editable, reviewOrder, type BidLabels } from './bidLabels'

const sample = { id: 'a', project_name: 'Veterinary clinic renovation', bid_number: null, estimator_id: 'one', account_manager_id: 'two',
  twin_source_bid_id: null, adopted_into_bid_id: null, working_board_archived_at: null, bid_date_sent: null }
const row: BidLabels = { bid_id: 'a', revision: 'v', reviewed: true, category: 'Healthcare', work: null, seed: null }

it('respects assignments and puts working bids before sent and archived bids', () => {
  expect(editable(sample, 'one', false, false)).toBe(true)
  expect(editable(sample, 'two', false, false)).toBe(true)
  expect(editable(sample, 'other', false, false)).toBe(false)
  expect(editable(sample, 'other', true, false)).toBe(true)
  expect(editable(sample, 'one', true, true)).toBe(false)
  expect(editable({ ...sample, estimator_id: null }, 'other', false, false)).toBe(true)
  expect(reviewOrder(sample)).toBeLessThan(reviewOrder({ ...sample, bid_date_sent: '2026-01-05' }))
  expect(reviewOrder(sample)).toBeLessThan(reviewOrder({ ...sample, working_board_archived_at: '2026-01-05' }))
})

it('uses saved choices for both current and peer bids, keeps missing labels missing and never changes values', () => {
  const bids = ['a', 'b'].map(id => ({ ...sample, id, address: null, outcome: 'won', bid_value: 4000, bid_date_sent: '2026-01-05' }))
  const records = bids.map(({ id }) => ({ id, number: id, category: 'Veterinary', work: 'Remodel', source: 'Issued', declared: 100000 }))
  const labels = new Map([['a', row], ['b', { ...row, bid_id: 'b', work: 'New' }]])
  const read = () => buildHistory(bids, new Map(bids.map(b => [b.id, null])), new Map(), records, labels)
  expect(read().profiles.get('a')?.work).toBe('')
  expect(boardWins(read(), 'a')).toBeNull()
  labels.set('a', { ...row, work: 'New' })
  expect(boardWins(read(), 'a')).toEqual({ count: 1, rate: '4.00%' })
  expect(read().profiles.get('a')?.reviewed?.declared).toBe(100000)
})
