import { describe, expect, it } from 'vitest'
import type { BidWithBuilder } from '../../types/bidWithBuilder'
import { plainWordsFailures } from '../plainWords'
import { plainSentence } from '../valuesInPlace'
import { buildPulsePersonBreakdown, pulsePeopleWithReaderFirst, type PulseBreakdownRole } from './pulsePersonBreakdown'
import {
  PULSE_BREAKDOWN_FOLLOWS,
  PULSE_BREAKDOWN_GCS_HINT,
  PULSE_BREAKDOWN_GCS_NOTE,
  PULSE_BREAKDOWN_GROUPS_HINT,
  PULSE_BREAKDOWN_ADDRESS_LINE,
  PULSE_BREAKDOWN_LINK_COPIED,
  PULSE_BREAKDOWN_WEEKS_OLDER,
  pulseAgeRuleSentence,
  pulseBreakdownBidAge,
  pulseBreakdownBidSub,
  pulseBreakdownGcMore,
  pulseBreakdownGroupCount,
  pulseBreakdownHasRolePick,
  pulseBreakdownLines,
  pulseBreakdownOpenGroup,
  pulseBreakdownRolePicks,
  pulseBreakdownSizeKey,
  pulseBreakdownSizeLines,
  pulseBreakdownWeekAxis,
  pulseBreakdownWeekBars,
  pulseBreakdownWeekName,
  pulseBreakdownWeeksEmpty,
  pulseBreakdownWeeksHint,
  pulseCompanyRateCell,
  pulsePct,
  pulsePointsGap,
  pulseRateCell,
  pulseTalliesSentence,
} from './pulseBreakdownWords'

// Every name and figure here is made up.
const TODAY = '2026-12-08'
const ME = 'u-avery'

function bid(id: string, value: number, outcome: string | null, sent: string, over: { amId?: string; estId?: string | null } = {}): BidWithBuilder {
  return {
    id,
    bid_date_sent: sent,
    bid_value: value,
    outcome,
    estimator_id: over.estId === undefined ? ME : over.estId,
    account_manager_id: over.amId ?? null,
    customers: null,
    bids_gc_builders: null,
  } as unknown as BidWithBuilder
}

const BIDS = [
  bid('w1', 600_000, 'won', '2026-11-02'),
  bid('l1', 1_400_000, 'lost', '2026-10-05'),
  bid('young', 1_400_000, null, '2026-11-20'),
  bid('half', 400_000, null, '2026-08-12'),
  bid('old', 200_000, null, '2026-05-20', { amId: ME }),
]
const read = (role: PulseBreakdownRole = 'both', bids = BIDS) =>
  buildPulsePersonBreakdown({ bids, userId: ME, role, todayYmd: TODAY, currentWeekStart: '2026-12-06', windowWeeks: 26 })

describe('pulseBreakdownLines', () => {
  const lines = pulseBreakdownLines(read(), 'Avery')
  const line = (key: string) => lines.find((l) => l.key === key)

  it('gives the eight figures in the card’s order, each with its value', () => {
    expect(lines.map((l) => [l.label, l.value])).toEqual([
      ['Bids touched', '5'],
      ['Worth', '$4,000,000.00'],
      ['Won', '1'],
      ['Lost', '1'],
      ['Waiting', '3'],
      ['Won rate by count', '50%'],
      ['Won rate by dollars', '30%'],
      ['With age counted', '25%'],
    ])
  })

  it('says the rule behind each, with its values marked', () => {
    expect(plainSentence(line('touched')?.why ?? '')).toBe('A sent bid that names Avery as estimator or account manager. A bid held in both roles counts once.')
    expect(plainSentence(line('byUsd')?.why ?? '')).toBe('$600,000.00 won of $2,000,000.00 marked.')
    expect(line('byUsd')?.why).not.toBe(plainSentence(line('byUsd')?.why ?? ''))
    expect(plainSentence(line('byCount')?.why ?? '')).toBe('1 won of the 2 marked. Waiting bids are left out. Under 5 marked bids is a small sample.')
    // 400,000 at half and 200,000 at 95%.
    expect(plainSentence(line('withAge')?.why ?? '')).toBe('A waiting bid counts as 50% lost after 90 days and 95% lost after 180 days. That adds $390,000.00 of losses.')
  })

  it('names the one role when the breakdown reads one', () => {
    expect(pulseBreakdownLines(read('est'), 'Avery')[0]?.why).toBe('A sent bid that names Avery as estimator.')
    expect(pulseBreakdownLines(read('am'), 'Avery')[0]?.why).toBe('A sent bid that names Avery as account manager.')
  })

  it('says so when nothing is marked, and when no waiting bid is old', () => {
    const waitingOnly = pulseBreakdownLines(read('both', [bid('young', 10_000, null, '2026-11-20')]), 'Avery')
    expect(waitingOnly.find((l) => l.key === 'byCount')).toMatchObject({ value: '—', why: 'No bid is marked won or lost yet.' })
    expect(waitingOnly.find((l) => l.key === 'withAge')?.why).toBe(`${pulseAgeRuleSentence()} No waiting bid is that old.`)
  })

  it('says the Worth rule for one bid as it does for several', () => {
    const worth = (b: ReturnType<typeof read>) => plainSentence(pulseBreakdownLines(b, 'Avery').find((l) => l.key === 'worth')?.why ?? '')
    expect(worth(read())).toBe('The bid value of those 5 bids.')
    // Under Account manager Avery holds one bid.
    expect(worth(read('am'))).toBe('The bid value of that 1 bid.')
    expect(worth(read('both', []))).toBe('The bid value of those 0 bids.')
  })

  it('keeps every sentence to plain words', () => {
    const words = [...lines.map((l) => plainSentence(l.why)), PULSE_BREAKDOWN_FOLLOWS, PULSE_BREAKDOWN_GROUPS_HINT]
    expect(words.flatMap((w) => plainWordsFailures(w))).toEqual([])
  })
})

describe('the picks, the groups and a bid’s line', () => {
  it('offers the role picks only to a person who holds both roles', () => {
    const both = read()
    expect(pulseBreakdownHasRolePick(both.roleCounts)).toBe(true)
    expect(pulseBreakdownRolePicks(both.roleCounts).map((p) => p.label)).toEqual(['Both roles, each bid once', 'Estimator · 5', 'Account manager · 1'])
    expect(pulseBreakdownHasRolePick(read('both', [bid('a', 1, 'won', '2026-11-02')]).roleCounts)).toBe(false)
  })

  it('opens on the list to chase, else on the first group that holds a bid', () => {
    expect(pulseBreakdownOpenGroup(read().groups)).toBe('waitingOld')
    expect(pulseBreakdownOpenGroup(read('both', [bid('l', 1, 'lost', '2026-11-02')]).groups)).toBe('lost')
    expect(pulseBreakdownOpenGroup(read('both', []).groups)).toBeNull()
  })

  it('writes a bid’s line and a waiting bid’s age', () => {
    const old = read().groups.find((g) => g.id === 'waitingOld')?.bids ?? []
    expect(old.map((b) => pulseBreakdownBidAge(b))).toEqual(['202 days · 95% lost', '118 days · 50% lost'])
    expect(pulseBreakdownBidSub(old[0]!, 'Northgate Builders')).toBe('Northgate Builders · sent May 20 · both roles')
    expect(pulseBreakdownBidSub(old[1]!, null)).toBe('sent Aug 12 · estimator')
    expect(pulseBreakdownBidAge(read().groups.find((g) => g.id === 'won')!.bids[0]!)).toBeNull()
    expect(pulseBreakdownGroupCount(1)).toBe('1 bid')
    expect(pulseBreakdownGroupCount(12)).toBe('12 bids')
    expect(pulsePct(0.004)).toBe('under 1%')
  })

  it('moves the reader’s own card to the front and leaves the rest in order', () => {
    const cards = [{ userId: 'a' }, { userId: 'b' }, { userId: 'c' }]
    expect(pulsePeopleWithReaderFirst(cards, 'c').map((p) => p.userId)).toEqual(['c', 'a', 'b'])
    expect(pulsePeopleWithReaderFirst(cards, 'nobody').map((p) => p.userId)).toEqual(['a', 'b', 'c'])
    expect(pulsePeopleWithReaderFirst(cards, null).map((p) => p.userId)).toEqual(['a', 'b', 'c'])
  })
})

describe('by the size of the bid, against the company', () => {
  // Blake's won bid lifts the company's rate over $500k from 30% to 65%.
  const withBlake = [...BIDS, bid('c1', 2_000_000, 'won', '2026-11-03', { estId: 'u-blake' })]
  const sizes = pulseBreakdownSizeLines(read('both', withBlake))
  const size = (id: string) => sizes.find((s) => s.id === id)!

  it('gives one line a size, the smallest first, with the person’s rate by dollars', () => {
    expect(sizes.map((s) => [s.label, s.rate])).toEqual([
      ['Under $10k', 'no read'],
      ['$10k to $50k', 'no read'],
      ['$50k to $500k', 'no read'],
      ['Over $500k', '30%'],
    ])
    expect(size('giant').personShare).toBeCloseTo(0.3)
    expect(size('giant').companyShare).toBeCloseTo(0.65)
    expect(size('small').personShare).toBeNull()
    expect(size('small').companyShare).toBeNull()
  })

  it('says what the person’s bids of a size hold, then the company’s rate', () => {
    expect(plainSentence(size('giant').why)).toBe('1 won for $600,000.00, 1 lost for $1,400,000.00, 1 with no mark. A small sample. The company wins 65%.')
    expect(size('giant').why).not.toBe(plainSentence(size('giant').why))
    // Waiting bids alone: no rate, and no small-sample line, since nothing is marked.
    expect(plainSentence(size('large').why)).toBe('0 won, 0 lost, 2 with no mark. The company has none marked.')
    expect(plainSentence(size('small').why)).toBe('No sent bid of this size. The company has none marked.')
    expect(plainSentence(pulseTalliesSentence({ won: { count: 0, usd: 0 }, lost: { count: 2, usd: 30_000 }, waiting: { count: 0, usd: 0 } }))).toBe(
      '0 won, 2 lost for $30,000.00, 0 with no mark.',
    )
  })

  it('reads the gap in whole points, from the two percents as drawn', () => {
    expect(size('giant').gap).toEqual({ points: -35, text: '−35 pts', spoken: '35 points below the company' })
    expect(size('large').gap).toBeNull()
    expect(pulsePointsGap(0.674, 0.546)).toEqual({ points: 12, text: '+12 pts', spoken: '12 points above the company' })
    expect(pulsePointsGap(0.31, 0.3)).toEqual({ points: 1, text: '+1 pt', spoken: '1 point above the company' })
    expect(pulsePointsGap(0.302, 0.298)).toEqual({ points: 0, text: '0 pts', spoken: 'Level with the company' })
    expect(pulsePointsGap(null, 0.3)).toBeNull()
    expect(pulsePointsGap(0.3, null)).toBeNull()
    // With no other person on the board the company is the person, and the gap is level.
    expect(pulseBreakdownSizeLines(read()).find((s) => s.id === 'giant')?.gap?.points).toBe(0)
  })

  it('keeps every sentence to plain words', () => {
    const words = [...sizes.map((s) => plainSentence(s.why)), pulseBreakdownSizeKey('Avery')]
    expect(words.flatMap((w) => plainWordsFailures(w))).toEqual([])
  })
})

describe('by GC, against the company', () => {
  it('writes a rate by count in a cell, marked on a small sample', () => {
    expect(pulseRateCell({ byCount: 0.571, smallSample: false })).toBe('57%')
    expect(pulseRateCell({ byCount: 0.5, smallSample: true })).toBe('50% *')
    expect(pulseRateCell({ byCount: 0, smallSample: true })).toBe('0% *')
    expect(pulseRateCell({ byCount: null, smallSample: true })).toBe('—')
    // Her one GC here: one won of two marked.
    expect(pulseRateCell(read().gcs[0]!.person)).toBe('50% *')
    expect(pulseCompanyRateCell(0.45)).toBe('45%')
    expect(pulseCompanyRateCell(null)).toBe('—')
  })

  it('names the row that stands for the GCs past the few', () => {
    expect(pulseBreakdownGcMore(4)).toBe('4 more GCs')
    expect(pulseBreakdownGcMore(1)).toBe('1 more GC')
  })

  it('keeps its sentences to plain words', () => {
    expect([PULSE_BREAKDOWN_GCS_HINT, PULSE_BREAKDOWN_GCS_NOTE].flatMap((w) => plainWordsFailures(w))).toEqual([])
    expect(PULSE_BREAKDOWN_GCS_NOTE).toBe('Won by count, among marked bids. A rate with * has under 5 marked bids. A dash means none is marked yet.')
  })
})

describe('the weeks', () => {
  // The window is the 26 weeks ending with the week of Dec 6. The bid of May 20 is older than all of them.
  const bars = pulseBreakdownWeekBars(read().weeks)
  const bar = (weekStart: string) => bars.find((b) => b.weekStart === weekStart)!

  it('gives one bar a week, oldest first, with its bids and its dollars', () => {
    expect(bars).toHaveLength(26)
    expect(bars[0]?.weekStart).toBe('2026-06-14')
    expect(bars[25]?.weekStart).toBe('2026-12-06')
    expect(bars.filter((b) => b.count > 0).map((b) => [b.weekStart, b.count, b.totalUsd, b.bidIds])).toEqual([
      ['2026-08-09', 1, 400_000, ['half']],
      ['2026-10-04', 1, 1_400_000, ['l1']],
      ['2026-11-01', 1, 600_000, ['w1']],
      ['2026-11-15', 1, 1_400_000, ['young']],
    ])
  })

  it('scales a bar by the root of its dollars, so a small week still shows beside a huge one', () => {
    expect(bar('2026-10-04').height).toBe(1)
    expect(bar('2026-11-01').height).toBeCloseTo(Math.sqrt(600 / 1400))
    expect(bar('2026-08-09').height).toBeCloseTo(Math.sqrt(400 / 1400))
    expect(bar('2026-06-14').height).toBe(0)
    expect(bar('2026-06-14').parts).toEqual([])
  })

  it('stacks a week by outcome from the top down, and leaves an outcome with no dollars out', () => {
    expect(bar('2026-11-01').parts).toEqual([{ id: 'won', share: 1 }])
    const mixed = pulseBreakdownWeekBars(
      read('both', [bid('a', 300_000, 'won', '2026-11-02'), bid('b', 100_000, 'lost', '2026-11-03'), bid('c', 0, null, '2026-11-04')]).weeks,
    ).find((b) => b.weekStart === '2026-11-01')!
    expect(mixed.parts).toEqual([
      { id: 'won', share: 0.75 },
      { id: 'lost', share: 0.25 },
    ])
    // A bid with no dollars is still one of the week's bids.
    expect(mixed.count).toBe(3)
    expect(mixed.spoken).toBe('Week of Nov 1: 3 bids, $400,000.00 sent')
  })

  it('names a week and says it whole', () => {
    expect(pulseBreakdownWeekName('2026-11-29')).toBe('Week of Nov 29')
    expect(bar('2026-11-01').spoken).toBe('Week of Nov 1: 1 bid, $600,000.00 sent')
    expect(bar('2026-06-14').spoken).toBe('Week of Jun 14: no bid sent')
  })

  it('marks the first week, the middle one and this week under the bars', () => {
    expect(pulseBreakdownWeekAxis(read().weeks)).toEqual(['Jun 14', 'Sep 6', 'This week'])
    expect(pulseBreakdownWeekAxis([{ weekStart: '2026-12-06' }])).toEqual(['This week'])
    expect(pulseBreakdownWeekAxis([])).toEqual([])
  })

  it('reads empty when every bid is older than the window', () => {
    const older = pulseBreakdownWeekBars(read('both', [bid('old', 200_000, null, '2026-05-20')]).weeks)
    expect(older.every((b) => b.count === 0 && b.height === 0)).toBe(true)
    expect(pulseBreakdownWeeksEmpty(26)).toBe('No bid was sent in the last 26 weeks, in this view.')
  })

  it('keeps its sentences to plain words', () => {
    const words = [pulseBreakdownWeeksHint(26), pulseBreakdownWeeksEmpty(26), PULSE_BREAKDOWN_WEEKS_OLDER, PULSE_BREAKDOWN_ADDRESS_LINE, PULSE_BREAKDOWN_LINK_COPIED]
    expect(words.flatMap((w) => plainWordsFailures(w))).toEqual([])
    expect(pulseBreakdownWeeksHint(26)).toBe('Dollars sent each week, the last 26. Press a week to list its bids.')
  })
})
