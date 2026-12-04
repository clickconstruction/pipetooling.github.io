import { describe, expect, it } from 'vitest'
import { bidHoursByBid, bidHoursCalls, bidHoursSeenOnlyLine, bidHoursWords, bidLaborRecordedNote, bidSplitCost, readBidHours } from './bidHours'

const B412 = '00000000-0000-0000-0000-000000000412'
const B431 = '00000000-0000-0000-0000-000000000431'
const DANA = '00000000-0000-0000-0000-0000000000d1'
const KIM = '00000000-0000-0000-0000-0000000000c2'

const answered = [
  { kind: 'split', bid_id: B412, user_id: DANA, person_id: 'p-dana', person_name: 'Dana Whitlock', work_date: '2026-12-02', seconds: 12750, basis: 'timed' },
  { kind: 'split', bid_id: B431, user_id: DANA, person_id: 'p-dana', person_name: 'Dana Whitlock', work_date: '2026-12-02', seconds: 13137, basis: 'timed' },
  { kind: 'split', bid_id: B412, user_id: KIM, person_id: null, person_name: 'Kim Ortega', work_date: '2026-12-01', seconds: 300, basis: 'timed' },
  { kind: 'split', bid_id: B412, user_id: DANA, person_id: 'p-dana', person_name: 'Dana Whitlock', work_date: '2026-11-20', seconds: 3000, basis: 'seen_only' },
  { kind: 'split', bid_id: B412, user_id: DANA, person_id: 'p-dana', person_name: 'Dana Whitlock', work_date: '2026-11-19', seconds: 1500, basis: 'seen_only' },
  { kind: 'clocked', bid_id: B412, user_id: null, person_id: 'p-dana', person_name: 'Dana Whitlock', work_date: '2026-11-10', seconds: 14400, basis: 'clocked' },
]

describe('readBidHours', () => {
  it('reads the rows the function answers', () => {
    const rows = readBidHours(answered)
    expect(rows).toHaveLength(6)
    expect(rows[0]).toEqual({ kind: 'split', bidId: B412, userId: DANA, personId: 'p-dana', personName: 'Dana Whitlock', workDate: '2026-12-02', seconds: 12750, basis: 'timed' })
    expect(rows[5]?.basis).toBe('clocked')
  })

  it('leaves out what is not a row of hours, and names a person with no name', () => {
    expect(readBidHours(null)).toEqual([])
    expect(readBidHours({})).toEqual([])
    const rows = readBidHours([
      null,
      { kind: 'other', bid_id: B412, work_date: '2026-12-02', seconds: 60 },
      { kind: 'split', bid_id: '', work_date: '2026-12-02', seconds: 60 },
      { kind: 'split', bid_id: B412, work_date: 'soon', seconds: 60 },
      { kind: 'split', bid_id: B412, work_date: '2026-12-02', seconds: 0 },
      { kind: 'split', bid_id: B412, work_date: '2026-12-02T00:00:00', seconds: '90', person_name: '  ' },
    ])
    expect(rows).toEqual([{ kind: 'split', bidId: B412, userId: null, personId: null, personName: 'Someone', workDate: '2026-12-02', seconds: 90, basis: 'timed' }])
  })
})

describe('bidHoursCalls', () => {
  it('asks for no id twice and no more than a call takes', () => {
    expect(bidHoursCalls(['a', 'b', 'a', '', 'c'], 2)).toEqual([['a', 'b'], ['c']])
    expect(bidHoursCalls([])).toEqual([])
  })
})

describe('bidHoursWords', () => {
  it('says hours to the minute', () => {
    expect(bidHoursWords(12750)).toBe('3 h 33 min')
    expect(bidHoursWords(13137)).toBe('3 h 39 min')
    expect(bidHoursWords(900)).toBe('15 min')
    expect(bidHoursWords(7200)).toBe('2 h')
    expect(bidHoursWords(20)).toBe('under a minute')
    expect(bidHoursWords(0)).toBe('0 min')
  })
})

describe('bidHoursByBid', () => {
  it('adds a bid up by kind and by person, the most hours first', () => {
    const by = bidHoursByBid(readBidHours(answered))
    const b = by.get(B412)!
    expect(b.splitSeconds).toBe(12750 + 300 + 3000 + 1500)
    expect(b.clockedSeconds).toBe(14400)
    expect(b.seconds).toBe(b.splitSeconds + b.clockedSeconds)
    expect(b.seenOnlyDays).toBe(2)
    expect(b.people.map((p) => [p.personName, p.splitSeconds, p.clockedSeconds])).toEqual([
      ['Dana Whitlock', 17250, 14400],
      ['Kim Ortega', 300, 0],
    ])
    expect(by.get(B431)?.seconds).toBe(13137)
    expect(by.get(B431)?.seenOnlyDays).toBe(0)
  })
})

describe('bidHoursSeenOnlyLine', () => {
  it('says how many days are older ones, and nothing when none is', () => {
    expect(bidHoursSeenOnlyLine(0)).toBe('')
    expect(bidHoursSeenOnlyLine(1)).toBe('1 day is seen time only before 2 Dec 2026')
    expect(bidHoursSeenOnlyLine(2)).toBe('2 days are seen time only before 2 Dec 2026')
  })
})

describe('bidSplitCost', () => {
  it('costs the split hours at the rate each person was paid, and leaves the clocked hours to their own reader', () => {
    const rows = readBidHours(answered).filter((r) => r.bidId === B412)
    const usd = bidSplitCost(rows, (r) => (r.personId === 'p-dana' ? 22 : null))
    expect(usd).toBeCloseTo(((12750 + 3000 + 1500) / 3600) * 22, 6)
  })
})

describe('bidLaborRecordedNote', () => {
  it('says the part split from office days, and the older days after it', () => {
    expect(bidLaborRecordedNote(0, 3)).toBe('')
    expect(bidLaborRecordedNote(undefined, undefined)).toBe('')
    expect(bidLaborRecordedNote(2.54, 0)).toBe('2.5 h of it split from office days')
    expect(bidLaborRecordedNote(2.5, 2)).toBe('2.5 h of it split from office days, 2 days are seen time only before 2 Dec 2026')
  })
})
