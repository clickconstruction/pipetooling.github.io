import { describe, expect, it } from 'vitest'
import { BID_DAY_COLORS } from './bidDay'
import { bidDayColorOrder, bidDayCountWords, buildSessionBidLabels, type BidDayKeptRow } from './bidDayLabels'
import { STRIP_BLOCKS_SHOWN, bidWeekCount, bidWeekTitle, bidWeekWords, buildBidDayStrip } from './bidDayStrip'

// Every bid and time here is made up.
const T0 = Date.parse('2026-10-06T14:00:00Z')
const row = (bidId: string, extra: Partial<BidDayKeptRow> = {}): BidDayKeptRow => ({
  bidId,
  state: 'kept',
  source: 'app',
  seenSeconds: 600,
  tabs: ['pricing'],
  changes: 1,
  seen: null,
  ...extra,
})

describe('buildBidDayStrip', () => {
  it('draws one block a kept bid, in the day’s order and colours', () => {
    const strip = buildBidDayStrip([
      row('b-late', { seen: [[T0 + 3_600_000, 300]] }),
      row('b-early', { seen: [[T0, 300]] }),
      row('b-hand', { source: 'person', changes: 0, seen: null }),
    ])
    expect(strip?.bidIds).toEqual(['b-early', 'b-late', 'b-hand'])
    expect(strip?.blocks.map((b) => b.color)).toEqual([BID_DAY_COLORS[0], BID_DAY_COLORS[1], BID_DAY_COLORS[2]])
    expect(strip?.words).toBe('Bids · 3')
  })

  it('has no strip for a day that kept no bid', () => {
    expect(buildBidDayStrip([])).toBeNull()
    // A bid taken off the list is not on it.
    expect(buildBidDayStrip([row('b1', { state: 'off' })])).toBeNull()
  })

  it('counts every bid and draws no more blocks than a cell can show', () => {
    const many = Array.from({ length: 11 }, (_, i) => row(`b${String(i).padStart(2, '0')}`))
    const strip = buildBidDayStrip(many)
    expect(strip?.blocks).toHaveLength(STRIP_BLOCKS_SHOWN)
    expect(strip?.bidIds).toHaveLength(11)
    expect(strip?.words).toBe('Bids · 11')
  })

  it('gives a bid the colour its label has on the session', () => {
    const rows = [row('b2', { seen: [[T0 + 600_000, 300]] }), row('b1', { seen: [[T0, 300]] })]
    const strip = buildBidDayStrip(rows)
    const labels = buildSessionBidLabels({
      rows,
      sessions: [{ id: 's1', inMs: T0, outMs: T0 + 7_200_000 }],
      nowMs: T0 + 9_000_000,
      nameOf: (bidId) => ({ number: bidId, name: 'ZZ Test' }),
    })
    const labelColor = new Map((labels.get('s1')?.labels ?? []).map((l) => [l.bidId, l.color]))
    for (const b of strip?.blocks ?? []) expect(labelColor.get(b.bidId)).toBe(b.color)
    expect(bidDayColorOrder(rows).map((o) => o.row.bidId)).toEqual(['b1', 'b2'])
  })
})

describe('the week’s line', () => {
  it('counts a bid once, however many days kept it', () => {
    const mon = buildBidDayStrip([row('b1'), row('b2'), row('b3')])
    const tue = buildBidDayStrip([row('b1'), row('b4')])
    expect(bidWeekCount([mon, null, tue, undefined])).toBe(4)
    expect(bidWeekCount([null, undefined])).toBe(0)
  })

  it('says the count in a word or two, and nothing for a week with no kept list', () => {
    expect(bidWeekWords(0)).toBe('')
    expect(bidWeekWords(1)).toBe('1 bid')
    expect(bidWeekWords(5)).toBe('5 bids')
    expect(bidWeekTitle(0)).toBe('')
    expect(bidWeekTitle(1)).toBe('1 bid on the days of this week whose list was kept')
    expect(bidWeekTitle(5)).toBe('5 different bids on the days of this week whose list was kept')
    expect(bidDayCountWords(2)).toBe('Bids · 2')
  })
})
