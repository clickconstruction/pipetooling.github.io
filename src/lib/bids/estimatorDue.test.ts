import { describe, expect, it } from 'vitest'
import { dueCounts, dueTone, dueWords, nextOfficeDay, openBidState, openBidsToSend, placeOpenBids, soonWords, type OpenBid } from './estimatorDue'
import type { EstimatorDayEntry } from './estimatorWeek'

const THU = '2026-12-17'
const FRI = '2026-12-18'

const bid = (id: string, more: Partial<OpenBid> = {}): OpenBid => ({
  id,
  bid_number: id,
  service_type_id: null,
  project_name: 'Ridgeway Medical Office',
  bid_due_date: null,
  bid_value: null,
  outcome: null,
  bid_date_sent: null,
  estimator_id: null,
  created_by: null,
  hasCounts: false,
  ...more,
})
const ids = (bids: readonly OpenBid[] | undefined) => (bids ?? []).map((b) => b.id)
const worked = (bidId: string, seconds = 60): EstimatorDayEntry => ({ bidId, kind: 'seen', seconds })

describe('openBidsToSend', () => {
  it('keeps people’s unsent bids, the soonest due first and the undated last', () => {
    const bids = [
      bid('12'),
      bid('9'),
      bid('late', { bid_due_date: '2026-12-01' }),
      bid('soon', { bid_due_date: THU }),
      bid('sent', { bid_date_sent: '2026-12-01' }),
      bid('lost', { outcome: 'lost' }),
      bid('zz', { project_name: 'ZZ Shadow Ridgeway' }),
      bid('robot', { estimator_id: 'twin' }),
      bid('robot-made', { created_by: 'twin' }),
    ]
    expect(ids(openBidsToSend(bids, new Set(['twin'])))).toEqual(['late', 'soon', '9', '12'])
  })
})

describe('the due day', () => {
  it('takes Monday as the next office day from a Friday and a weekend', () => {
    expect([THU, FRI, '2026-12-19', '2026-12-20'].map(nextOfficeDay)).toEqual([FRI, '2026-12-21', '2026-12-21', '2026-12-21'])
  })

  it('is soon through the next office day', () => {
    expect([null, '2026-12-16', THU, FRI, '2026-12-19'].map((d) => dueTone(d, THU))).toEqual(['none', 'past', 'soon', 'soon', 'later'])
    expect(dueTone('2026-12-21', FRI)).toBe('soon')
  })

  it('says the day in words', () => {
    expect([null, '2026-12-14', THU, FRI, '2026-12-22'].map((d) => dueWords(d, THU))).toEqual(['no due date', 'was due Mon, Dec 14', 'due today', 'due tomorrow', 'due Tue, Dec 22'])
    expect(dueWords('2025-10-27', THU)).toBe('was due Oct 27, 2025')
    expect([soonWords(THU), soonWords(FRI)]).toEqual(['due by tomorrow', 'due by Mon, Dec 21'])
  })
})

describe('openBidState', () => {
  it('says how far along a bid is, and not *Not counted* when the reader cannot tell', () => {
    expect([bid('a', { bid_value: 5000 }), bid('b', { hasCounts: true }), bid('c'), bid('d', { hasCounts: null }), bid('e', { bid_value: 0 })].map(openBidState)).toEqual([
      'Priced, not sent',
      'Counted, not priced',
      'Not counted',
      'Not priced',
      'Not counted',
    ])
  })
})

describe('placeOpenBids', () => {
  const days = new Map([
    ['a|2026-12-15', [worked('shared', 900), worked('loose')]],
    ['b|2026-12-16', [worked('shared')]],
    ['gone|2026-12-16', [worked('left')]],
  ])
  const place = (bids: OpenBid[]) => placeOpenBids({ bids, days, shownIds: new Set(['a', 'b']) })

  it('gives a bid to its estimator when they are on the page, whoever worked on it last', () => {
    expect(ids(place([bid('shared', { estimator_id: 'a' })]).byPerson.get('a'))).toEqual(['shared'])
  })

  it('gives a bid with no estimator here to whoever worked on it last', () => {
    const { byPerson, unattended } = place([bid('shared', { estimator_id: 'quiet' }), bid('loose')])
    expect([ids(byPerson.get('b')), ids(byPerson.get('a')), unattended]).toEqual([['shared'], ['loose'], []])
  })

  it('calls the rest unattended, and puts every bid in one place', () => {
    const bids = [bid('shared'), bid('loose'), bid('none'), bid('quiet', { estimator_id: 'quiet' }), bid('left')]
    const { byPerson, unattended } = place(bids)
    expect(ids(unattended)).toEqual(['none', 'quiet', 'left'])
    expect([...byPerson.values()].flat().length + unattended.length).toBe(bids.length)
  })
})

describe('dueCounts', () => {
  it('counts due soon with no price, and every past due bid priced or not', () => {
    const c = dueCounts([bid('soon', { bid_due_date: FRI }), bid('priced', { bid_due_date: THU, bid_value: 10 }), bid('past', { bid_due_date: '2026-12-01', bid_value: 10 }), bid('undated')], THU)
    expect([ids(c.soonNotPriced), ids(c.pastDue)]).toEqual([['soon'], ['past']])
  })
})
