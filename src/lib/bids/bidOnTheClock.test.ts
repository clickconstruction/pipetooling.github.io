/**
 * A bid's kept days as lines (punch list #469, step 5). Made-up people and days.
 */
import { describe, expect, it } from 'vitest'
import { bidOnTheClockCountWords, bidOnTheClockHoursWords, bidOnTheClockLines, BID_ON_THE_CLOCK_NAMELESS, type BidOnTheClockRow } from './bidOnTheClock'
import type { BidHoursRow } from './bidHours'

const row = (over: Partial<BidOnTheClockRow>): BidOnTheClockRow => ({
  userId: 'u-dana', workDate: '2026-12-01', source: 'app', seenSeconds: 3000, tabs: ['pricing'], changes: 4, ...over,
})
const names: Record<string, string> = { 'u-dana': 'Dana Whitlock', 'u-ben': 'Ben Arroyo' }
const nameOf = (id: string) => names[id]
const TODAY = '2026-12-03'

describe('bidOnTheClockLines', () => {
  it('says the person, the day, what was done and the size seen', () => {
    const [line] = bidOnTheClockLines([row({})], nameOf, TODAY)
    expect(line).toMatchObject({ who: 'Dana Whitlock', day: 'Tue, Dec 1', kind: 'changed', did: 'priced', size: '50 minutes seen' })
  })

  it('puts the newest day first, then the names in order', () => {
    const lines = bidOnTheClockLines(
      [row({ workDate: '2026-11-30' }), row({ userId: 'u-dana', workDate: '2026-12-02' }), row({ userId: 'u-ben', workDate: '2026-12-02' })],
      nameOf,
      TODAY,
    )
    expect(lines.map((l) => `${l.who} ${l.workDate}`)).toEqual(['Ben Arroyo 2026-12-02', 'Dana Whitlock 2026-12-02', 'Dana Whitlock 2026-11-30'])
  })

  it('says no size under five minutes', () => {
    const [line] = bidOnTheClockLines([row({ seenSeconds: 240, changes: 0, tabs: [] })], nameOf, TODAY)
    expect(line).toMatchObject({ kind: 'opened', did: 'opened', size: '' })
  })

  it('reads a bid added by hand as added, with no size', () => {
    const [line] = bidOnTheClockLines([row({ source: 'person', seenSeconds: 0, changes: 0, tabs: null })], nameOf, TODAY)
    expect(line).toMatchObject({ kind: 'added', did: 'added', size: '' })
  })

  it('names the year of a day in another year, and a person with no name read', () => {
    const [line] = bidOnTheClockLines([row({ userId: 'u-gone', workDate: '2025-12-30' })], nameOf, TODAY)
    expect(line).toMatchObject({ who: BID_ON_THE_CLOCK_NAMELESS, day: 'Dec 30, 2025' })
  })

  it('keeps one line a person a day, and leaves out a row with no day', () => {
    const lines = bidOnTheClockLines([row({}), row({ seenSeconds: 60 }), row({ workDate: '' })], nameOf, TODAY)
    expect(lines).toHaveLength(1)
    expect(lines[0]?.size).toBe('50 minutes seen')
  })
})

describe('bidOnTheClockCountWords', () => {
  const mon = '2026-12-07'
  const tue = '2026-12-08'
  const wed = '2026-12-09'

  it('counts the days, and the people once there are two', () => {
    expect(bidOnTheClockCountWords([{ userId: 'a', workDate: mon }])).toBe('1 day kept')
    expect(bidOnTheClockCountWords([{ userId: 'a', workDate: mon }, { userId: 'a', workDate: tue }])).toBe('2 days kept')
    expect(bidOnTheClockCountWords([{ userId: 'a', workDate: mon }, { userId: 'b', workDate: tue }, { userId: 'a', workDate: wed }])).toBe('3 days kept by 2 people')
    // Hours clocked straight onto the bid are never counted as kept days.
    expect(bidOnTheClockCountWords([{ userId: 'a', workDate: mon, kind: 'clocked' }])).toBe('1 day clocked onto the bid')
    expect(bidOnTheClockCountWords([{ userId: 'a', workDate: mon, kind: 'changed' }, { userId: 'a', workDate: tue, kind: 'opened' }, { userId: 'b', workDate: wed, kind: 'clocked' }])).toBe('2 days kept and 1 day clocked onto the bid by 2 people')
  })

  it('a day two people kept is one day (finding 1028)', () => {
    expect(bidOnTheClockCountWords([{ userId: 'a', workDate: mon }, { userId: 'b', workDate: mon }])).toBe('1 day kept by 2 people')
    expect(bidOnTheClockCountWords([{ userId: 'a', workDate: mon }, { userId: 'b', workDate: mon }, { userId: 'a', workDate: tue }])).toBe('2 days kept by 2 people')
    // The same day kept by one and clocked by another is a day of each kind.
    expect(bidOnTheClockCountWords([{ userId: 'a', workDate: mon }, { userId: 'b', workDate: mon, kind: 'clocked' }, { userId: 'c', workDate: mon, kind: 'clocked' }])).toBe('1 day kept and 1 day clocked onto the bid by 3 people')
    expect(bidOnTheClockCountWords([])).toBe('0 days kept')
  })
})

describe('the hours on the clock (punch list #475)', () => {
  const hours = (over: Partial<BidHoursRow>): BidHoursRow => ({
    kind: 'split', bidId: 'b-412', userId: 'u-dana', personId: 'p-dana', personName: 'Dana Whitlock', workDate: '2026-12-01', seconds: 12750, basis: 'timed', ...over,
  })

  it('gives a kept day the hours split onto the bid, beside the size the app saw', () => {
    const [line] = bidOnTheClockLines([row({})], nameOf, TODAY, [hours({})])
    expect(line).toMatchObject({ did: 'priced', size: '50 minutes seen', hours: '3 h 33 min', seconds: 12750, seenOnly: false })
  })

  it('says no hours for a day the read answered none for', () => {
    const [line] = bidOnTheClockLines([row({})], nameOf, TODAY, [hours({ userId: 'u-ben' })])
    expect(line).toMatchObject({ hours: '', seconds: 0 })
  })

  it('marks a day kept before the times of day were kept', () => {
    const [line] = bidOnTheClockLines([row({ workDate: '2026-11-20' })], nameOf, TODAY, [hours({ workDate: '2026-11-20', seconds: 3000, basis: 'seen_only' })])
    expect(line).toMatchObject({ hours: '50 min', seenOnly: true })
  })

  it('draws hours clocked straight onto the bid as lines of their own, a person a day', () => {
    const lines = bidOnTheClockLines([row({})], nameOf, TODAY, [
      hours({}),
      hours({ kind: 'clocked', basis: 'clocked', userId: null, workDate: '2026-12-02', seconds: 7200 }),
      hours({ kind: 'clocked', basis: 'clocked', userId: null, workDate: '2026-12-02', seconds: 1800 }),
      hours({ kind: 'clocked', basis: 'clocked', userId: 'u-ben', personId: null, personName: 'B. Arroyo', workDate: '2026-12-01', seconds: 3600 }),
    ])
    expect(lines.map((l) => [l.who, l.workDate, l.kind, l.did, l.size, l.hours])).toEqual([
      ['Dana Whitlock', '2026-12-02', 'clocked', 'clocked onto the bid', '', '2 h 30 min'],
      ['Ben Arroyo', '2026-12-01', 'clocked', 'clocked onto the bid', '', '1 h'],
      ['Dana Whitlock', '2026-12-01', 'changed', 'priced', '50 minutes seen', '3 h 33 min'],
    ])
  })

  it('adds the hours up under the list, and says how many days are older ones', () => {
    expect(bidOnTheClockHoursWords([])).toBe('')
    expect(bidOnTheClockHoursWords([{ seconds: 0, seenOnly: false }])).toBe('')
    expect(bidOnTheClockHoursWords([{ seconds: 12750, seenOnly: false }, { seconds: 900, seenOnly: false }])).toBe('3 h 48 min on the clock')
    expect(bidOnTheClockHoursWords([{ seconds: 3000, seenOnly: true }, { seconds: 600, seenOnly: false }])).toBe('1 h on the clock. 1 day is seen time only before 2 Dec 2026')
  })
})
