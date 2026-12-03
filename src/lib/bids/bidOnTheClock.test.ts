/**
 * A bid's kept days as lines (punch list #469, step 5). Made-up people and days.
 */
import { describe, expect, it } from 'vitest'
import { bidOnTheClockCountWords, bidOnTheClockLines, BID_ON_THE_CLOCK_NAMELESS, type BidOnTheClockRow } from './bidOnTheClock'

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
  it('counts the days, and the people once there are two', () => {
    expect(bidOnTheClockCountWords([{ userId: 'a' }])).toBe('1 day kept')
    expect(bidOnTheClockCountWords([{ userId: 'a' }, { userId: 'a' }])).toBe('2 days kept')
    expect(bidOnTheClockCountWords([{ userId: 'a' }, { userId: 'b' }, { userId: 'a' }])).toBe('3 days kept by 2 people')
  })
})
