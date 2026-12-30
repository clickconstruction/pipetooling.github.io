import { describe, it, expect } from 'vitest'
import type { BidWithBuilder } from '../../types/bidWithBuilder'
import { summary, peers, insightRows, bucket } from './estimatingInsights'
import { buildHistory, type ProjectReference } from './plumbingHistory'
const bid = (id: string, outcome: string, bid_value = 84000) =>
  ({
    id,
    project_name: 'Juniper Center',
    bid_value,
    agreed_value: 103000,
    bid_date_sent: '2026-12-03',
    outcome,
  }) as BidWithBuilder
const ref = (id: string): ProjectReference => ({
  bid_id: id,
  declared: 2000000,
  verified: true,
  source: 'State estimate',
  reference: id,
  revision: 'r',
  saved_at: '2026-12-05',
})
function run(bids: BidWithBuilder[], refs: ProjectReference[]) {
  const matches = new Map(bids.map((b) => [b.id, null]))
  const references = new Map(refs.map((r) => [r.bid_id, r]))
  const labels = new Map(
    bids.map((b) => [
      b.id,
      { bid_id: b.id, category: 'Healthcare', work: 'Remodel', reviewed: true, revision: '1', seed: null },
    ]),
  )
  const history = buildHistory(bids, matches, new Map(), [], labels, references)
  return insightRows(bids, matches, labels, history, references)
}
describe('Estimating Insights', () => {
  it('uses submitted price and keeps unpriced decisions in the rate but out of medians', () => {
    const rows = run(
      [
        bid('a', 'started_or_complete'),
        bid('b', 'lost'),
        bid('c', 'lost'),
        bid('d', 'pending'),
        { ...bid('e', 'lost'), loss_category: 'no_bid' },
      ],
      [ref('a'), { ...ref('b'), verified: false }],
    )
    const s = summary(rows)
    expect(s.decisions).toHaveLength(3)
    expect(s.rate).toBeCloseTo(100 / 3)
    expect(s.wins.value).toBeCloseTo(4.2)
    expect(s.losses.value).toBeNull()
    expect(bucket(rows[0]!, 'Bid share')).toBe('4 to <5%')
    expect(bucket(rows[1]!, 'Bid share')).toBe('Needs review')
    expect(s.excluded).toHaveLength(2)
  })
  it('keeps split filings, over-scope bids and the current bid out of comparisons', () => {
    const rows = run(
      [
        bid('a', 'won'),
        bid('b', 'lost'),
        bid('c', 'won', 2500000),
        bid('d', 'won'),
        { ...bid('e', 'lost'), loss_category: 'gc_lost' },
      ],
      [ref('a'), { ...ref('b'), reference: ' A ' }, ref('c'), ref('d'), ref('e')],
    )
    expect(rows[2]!.share).toBeNull()
    expect(summary(rows).excluded).toHaveLength(3)
    expect(peers(rows, rows[3]!, false, false, false).map((r) => r.id)).toEqual(['e'])
    expect(peers(rows, rows[3]!, false, true, false)).toHaveLength(0)
    expect(peers(rows, rows[3]!, false, false, true)).toHaveLength(0)
  })
  it('retains a confirmed city record over a manual estimate', () => {
    const b = bid('a', 'won')
    const matches = new Map([
      ['a', { city: 'Example', number: 'BP1', stage: 'issued', declared: 2100000, day: null, confirmed: true }],
    ])
    const manual = new Map([['a', ref('a')]])
    const h = buildHistory([b], matches, new Map(), [], new Map(), manual)
    expect(h.samples[0]?.share).toBe(4)
    expect(insightRows([b], matches, new Map(), h, manual)[0]?.source).toBe('Issued')
  })
})
