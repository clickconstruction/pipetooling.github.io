import { describe, expect, it } from 'vitest'
import {
  buildPulseBandItems,
  buildPulsePeopleView,
  buildPulsePersonRows,
  buildPulseStats,
  buildPulseWeeks,
  classifyPulseOutcome,
  emptyPulseHiddenPeopleState,
  estimatePulseBandTagPx,
  formatPulseMoney,
  parsePulseHiddenPeopleState,
  pulseBandRowCount,
  pulseBandTagBox,
  pulseBandTagSpanPx,
  pulseLast4StartYmd,
  pulseSentInDays,
  pulseWeekStarts,
  withAllPulsePeopleShown,
  withPulsePersonHidden,
  type PulseBandItem,
  type PulsePersonRow,
} from './estimatingPulse'
import type { BidWithBuilder } from '../../types/bidWithBuilder'

/** Minimal sent bid; `sent` is a YYYY-MM-DD civil date (noon Chicago ≈ UTC-5/6 safe at 18:00Z). */
function bid(over: {
  id: string
  sent?: string | null
  value?: number | null
  outcome?: string | null
  estId?: string | null
  estName?: string
  amId?: string | null
  amName?: string
}): BidWithBuilder {
  return {
    id: over.id,
    // A date with no time, as the column holds it.
    bid_date_sent: over.sent === null ? null : (over.sent ?? '2026-08-17'),
    bid_value: over.value ?? 100000,
    outcome: over.outcome ?? null,
    estimator_id: over.estId ?? null,
    estimator: over.estId ? { name: over.estName ?? 'Est', email: 'e@x.com' } : null,
    account_manager_id: over.amId ?? null,
    account_manager: over.amId ? { name: over.amName ?? 'Am', email: 'a@x.com' } : null,
  } as unknown as BidWithBuilder
}

// 2026-08-16 is a Sunday (company week start for the week containing 08/17).
const WEEK = '2026-08-16'

describe('classifyPulseOutcome', () => {
  it('maps like the Scoreboard: started counts as won, everything undecided waits', () => {
    expect(classifyPulseOutcome('won')).toBe('won')
    expect(classifyPulseOutcome('started_or_complete')).toBe('won')
    expect(classifyPulseOutcome('lost')).toBe('lost')
    expect(classifyPulseOutcome(null)).toBe('wait')
    expect(classifyPulseOutcome('not_yet_won_or_lost')).toBe('wait')
  })
})

describe('pulseWeekStarts / buildPulseWeeks', () => {
  it('emits consecutive weeks oldest→newest, including empty ones', () => {
    const starts = pulseWeekStarts(WEEK, 3)
    expect(starts).toEqual(['2026-08-02', '2026-08-09', '2026-08-16'])
    const weeks = buildPulseWeeks(
      [bid({ id: 'a', sent: '2026-08-17', value: 250000, outcome: 'won' })],
      WEEK,
      3,
    )
    expect(weeks).toHaveLength(3)
    expect(weeks[0]!.count).toBe(0)
    expect(weeks[2]!).toMatchObject({ wonDollars: 250000, waitDollars: 0, lostDollars: 0, count: 1, bidIds: ['a'] })
    expect(weeks[2]!.dateRange).toBe('08/16–08/22')
  })

  it('counts a bid sent on a Sunday in the week that Sunday starts, and a Saturday in the week before', () => {
    // The send day is a date with no time. Read as a moment it fell on the evening before in Chicago.
    const weeks = buildPulseWeeks(
      [bid({ id: 'sun', sent: '2026-08-16', value: 1000 }), bid({ id: 'sat', sent: '2026-08-15', value: 2000 })],
      WEEK,
      2,
    )
    expect(weeks.map((w) => w.bidIds)).toEqual([['sat'], ['sun']])
  })

  it('labels the first week and month changes only; unsent bids never count', () => {
    const weeks = buildPulseWeeks([bid({ id: 'u', sent: null })], '2026-08-09', 4)
    // 07/19, 07/26, 08/02, 08/09 → "Jul" on the first, "Aug" at the boundary
    expect(weeks.map((w) => w.monthLabel)).toEqual(['Jul', null, 'Aug', null])
    expect(weeks.every((w) => w.count === 0)).toBe(true)
  })
})

describe('pulseSentInDays', () => {
  it('counts the bids sent in a run of days, both ends in, with their dollars', () => {
    const bids = [
      bid({ id: 'a', sent: '2026-07-27', value: 1000 }),
      bid({ id: 'b', sent: '2026-08-02', value: 2000 }),
      bid({ id: 'c', sent: '2026-08-03', value: 4000 }),
      bid({ id: 'd', sent: null, value: 8000 }),
    ]
    expect(pulseSentInDays(bids, '2026-07-27', '2026-08-02')).toEqual({ count: 2, dollars: 3000 })
    expect(pulseSentInDays(bids, '2026-08-04', '2026-08-31')).toEqual({ count: 0, dollars: 0 })
  })

  it('reads the strip’s Last 4 weeks when it runs from the strip’s own first day', () => {
    const bids = [bid({ id: 'a', sent: '2026-08-17', value: 1000 }), bid({ id: 'b', sent: '2026-08-10', value: 2000 }), bid({ id: 'c', sent: '2026-05-04', value: 4000 })]
    const stats = buildPulseStats(bids, WEEK)
    expect(pulseSentInDays(bids, pulseLast4StartYmd(WEEK), '9999-12-31')).toEqual({ count: stats.last4Count, dollars: stats.last4Dollars })
  })
})

describe('buildPulseStats', () => {
  it('splits count and dollars by outcome, with a last-4-weeks slice', () => {
    const stats = buildPulseStats(
      [
        bid({ id: 'a', sent: '2026-08-17', value: 1000, outcome: 'won' }),
        bid({ id: 'b', sent: '2026-08-10', value: 2000, outcome: 'lost' }),
        bid({ id: 'c', sent: '2026-05-04', value: 4000, outcome: null }),
        bid({ id: 'd', sent: null, value: 8000 }),
      ],
      WEEK,
    )
    expect(stats).toMatchObject({
      sentCount: 3,
      sentDollars: 7000,
      last4Count: 2,
      last4Dollars: 3000,
      wonCount: 1,
      decidedCount: 2,
      wonDollars: 1000,
      decidedDollars: 3000,
      waitingCount: 1,
      waitingDollars: 4000,
    })
  })
})

describe('buildPulsePersonRows', () => {
  it('keeps roles separate but counts a dual-role bid once in the header', () => {
    const rows = buildPulsePersonRows(
      [
        bid({ id: 'a', value: 100, outcome: 'won', estId: 'u1', estName: 'Wendi', amId: 'u1', amName: 'Wendi' }),
        bid({ id: 'b', value: 200, outcome: 'lost', estId: 'u1', estName: 'Wendi' }),
        bid({ id: 'c', value: 400, outcome: null, estId: 'u2', estName: 'Bill', amId: 'u1', amName: 'Wendi' }),
      ],
      WEEK,
      2,
    )
    expect(rows.map((r) => r.displayName)).toEqual(['Wendi', 'Bill'])
    const wendi = rows[0]!
    expect(wendi).toMatchObject({ touchedCount: 3, touchedDollars: 700, combinedWon: 1, combinedDecided: 2 })
    expect(wendi.estimator).toMatchObject({ sentCount: 2, wonCount: 1, lostCount: 1, wonBidIds: ['a'], lostBidIds: ['b'] })
    expect(wendi.accountManager).toMatchObject({ sentCount: 2, wonCount: 1, waitingCount: 1, waitingBidIds: ['c'] })
    // all three sent this week → sparkline puts everything in the newest bucket
    expect(wendi.weeklyTouchedDollars).toEqual([0, 700])
    expect(rows[1]!.accountManager).toBeNull()
  })
})

describe('buildPulseBandItems', () => {
  it('sorts by pct, staggers close neighbors, dims small samples, appends ALL', () => {
    const people = buildPulsePersonRows(
      [
        bid({ id: 'a', outcome: 'won', estId: 'u1', estName: 'Wendi' }),
        bid({ id: 'b', outcome: 'lost', estId: 'u1', estName: 'Wendi' }),
        bid({ id: 'c', outcome: 'lost', estId: 'u1', estName: 'Wendi' }),
        bid({ id: 'd', outcome: 'won', estId: 'u2', estName: 'Taunya' }),
        bid({ id: 'e', outcome: null, estId: 'u3', estName: 'Grace' }),
      ],
      WEEK,
      1,
    )
    const stats = buildPulseStats(
      [
        bid({ id: 'a', outcome: 'won' }),
        bid({ id: 'b', outcome: 'lost' }),
        bid({ id: 'c', outcome: 'lost' }),
        bid({ id: 'd', outcome: 'won' }),
      ],
      WEEK,
    )
    const items = buildPulseBandItems(people, stats)
    // Grace has no decided bids → no dot. Order: Wendi 33.3, ALL 50, Taunya 100 — all ≥12 pts apart, no stagger.
    expect(items.map((i) => i.label)).toEqual(['Wendi', 'ALL', 'Taunya'])
    expect(items[0]).toMatchObject({ row: 0, smallSample: true })
    expect(items[1]).toMatchObject({ company: true, row: 0, pct: 50 })
    expect(items[2]).toMatchObject({ label: 'Taunya', row: 0, smallSample: true })
  })

  it('staggers only close neighbors, alternating rows', () => {
    const people = buildPulsePersonRows(
      [
        bid({ id: 'a', outcome: 'won', estId: 'u1', estName: 'Ann' }),
        bid({ id: 'b', outcome: 'lost', estId: 'u1', estName: 'Ann' }),
        bid({ id: 'c', outcome: 'won', estId: 'u2', estName: 'Bea' }),
        bid({ id: 'd', outcome: 'lost', estId: 'u2', estName: 'Bea' }),
      ],
      WEEK,
      1,
    )
    // Ann 50%, Bea 50%, ALL 50% — identical pcts must alternate 0,1,0.
    const stats = buildPulseStats(
      [bid({ id: 'a', outcome: 'won' }), bid({ id: 'b', outcome: 'lost' })],
      WEEK,
    )
    const items = buildPulseBandItems(people, stats)
    expect(items.map((i) => i.row)).toEqual([0, 1, 0])
  })

  /** A band person with only the fields the band reads. */
  function person(name: string, won: number, decided: number): PulsePersonRow {
    return {
      userId: name,
      displayName: name,
      touchedCount: decided,
      touchedDollars: 0,
      weeklyTouchedDollars: [],
      estimator: null,
      accountManager: null,
      combinedWon: won,
      combinedDecided: decided,
    }
  }
  const NO_COMPANY = { wonCount: 0, decidedCount: 0 }

  it('on a phone-wide band, staggers a tag pushed in from the right edge onto its neighbor', () => {
    // Avery 77.8%, Blake 100%: 22 points apart. At 343px Blake's tag slides in to [290, 343]
    // and would land on Avery's [240, 293]; at 1,100px they sit far apart.
    const people = [person('Avery', 7, 9), person('Blake', 2, 2)]
    expect(buildPulseBandItems(people, NO_COMPANY).map((i) => i.row)).toEqual([0, 0])
    expect(buildPulseBandItems(people, NO_COMPANY, { bandPx: 343 }).map((i) => i.row)).toEqual([0, 1])
    expect(buildPulseBandItems(people, NO_COMPANY, { bandPx: 1100 }).map((i) => i.row)).toEqual([0, 0])
  })

  it('does the same at the left edge, and leaves a desktop-wide band to the 12-point rule', () => {
    const people = [person('Cy', 0, 3), person('Dee', 1, 7), person('Eve', 1, 2)]
    // Cy 0%, Dee 14.3%, Eve 50%.
    expect(buildPulseBandItems(people, NO_COMPANY, { bandPx: 343 }).map((i) => i.row)).toEqual([0, 1, 0])
    expect(buildPulseBandItems(people, NO_COMPANY, { bandPx: 1100 }).map((i) => i.row)).toEqual([0, 0, 0])
    expect(buildPulseBandItems(people, NO_COMPANY, { bandPx: null }).map((i) => i.row)).toEqual([0, 0, 0])
  })

  /** The mock-up's crowd (punch list #203): four names in the band's first quarter, one close behind. */
  const CROWD = [person('Teo', 0, 6), person('Marisol', 1, 20), person('Dalton', 2, 18), person('Ruben', 4, 16), person('Kenji', 5, 15)]
  // Teo 0%, Marisol 5%, Dalton 11.1%, Ruben 25%, Kenji 33.3%.

  /** Pairs of tags on one row whose spans touch at `bandPx`, the 4 px gap counted. */
  function sameRowTouches(items: PulseBandItem[], bandPx: number): string[] {
    const out: string[] = []
    const spanOf = (it: PulseBandItem) => pulseBandTagSpanPx(it.pct, estimatePulseBandTagPx(it.label), bandPx)
    items.forEach((first, i) => {
      items.slice(i + 1).forEach((second) => {
        if (first.row !== second.row) return
        const a = spanOf(first)
        const b = spanOf(second)
        if (a[0] < b[1] + 4 && b[0] < a[1] + 4) out.push(`${first.label}/${second.label}`)
      })
    })
    return out
  }

  it('opens a third row on a phone-wide band when two cannot hold a crowded end', () => {
    // At 343 px (a 375 screen) Dalton's tag would land on Teo's and on Marisol's; at 288 px (320) Kenji's
    // lands on Marisol's and on Ruben's. Each takes the first row that is clear, and no two tags touch.
    const at375 = buildPulseBandItems(CROWD, NO_COMPANY, { bandPx: 343 })
    expect(at375.map((i) => i.row)).toEqual([0, 1, 2, 0, 1])
    expect(pulseBandRowCount(at375)).toBe(3)
    expect(sameRowTouches(at375, 343)).toEqual([])
    const at320 = buildPulseBandItems(CROWD, NO_COMPANY, { bandPx: 288 })
    expect(at320.map((i) => i.row)).toEqual([0, 1, 2, 0, 2])
    expect(pulseBandRowCount(at320)).toBe(3)
    expect(sameRowTouches(at320, 288)).toEqual([])
  })

  it('leaves a desk-wide band on two rows, placed by the 12-point rule as before', () => {
    // At 1,180 px (a 1,280 screen) 12 points is 142 px, wider than any tag, so the floor alone places the rows.
    const at1280 = buildPulseBandItems(CROWD, NO_COMPANY, { bandPx: 1180 })
    expect(at1280.map((i) => i.row)).toEqual([0, 1, 0, 0, 1])
    expect(at1280.map((i) => i.row)).toEqual(buildPulseBandItems(CROWD, NO_COMPANY).map((i) => i.row))
    expect(pulseBandRowCount(at1280)).toBe(2)
    expect(sameRowTouches(at1280, 1180)).toEqual([])
  })

  it('stacks tags on one mark three deep on a phone, then falls back to the row that clears first', () => {
    const people = [person('Ann', 1, 2), person('Bea', 1, 2), person('Cal', 1, 2), person('Dot', 1, 2)]
    // Four at 50%: the 12-point rule alternates the first two, the third finds both rows taken and opens
    // the third, the fourth finds nothing clear and takes the row whose last tag ends first (the first).
    expect(buildPulseBandItems(people, NO_COMPANY, { bandPx: 343 }).map((i) => i.row)).toEqual([0, 1, 2, 0])
    expect(buildPulseBandItems(people, NO_COMPANY).map((i) => i.row)).toEqual([0, 1, 0, 1])
  })

  it('counts the rows the tags take, none for an empty band', () => {
    expect(pulseBandRowCount([])).toBe(0)
    expect(pulseBandRowCount([{ row: 0 }, { row: 0 }])).toBe(1)
    expect(pulseBandRowCount([{ row: 0 }, { row: 1 }])).toBe(2)
    expect(pulseBandRowCount([{ row: 2 }])).toBe(3)
  })
})

describe('band tag placement', () => {
  it('lays each tag out in a box centered on its stem that reaches the nearer edge', () => {
    expect(pulseBandTagBox(0)).toEqual({ side: 'left', roomPct: 0 })
    expect(pulseBandTagBox(30)).toEqual({ side: 'left', roomPct: 60 })
    expect(pulseBandTagBox(50)).toEqual({ side: 'right', roomPct: 100 })
    expect(pulseBandTagBox(70)).toEqual({ side: 'right', roomPct: 60 })
    expect(pulseBandTagBox(100)).toEqual({ side: 'right', roomPct: 0 })
    expect(pulseBandTagBox(-5)).toEqual({ side: 'left', roomPct: 0 })
    expect(pulseBandTagBox(140)).toEqual({ side: 'right', roomPct: 0 })
  })

  it('keeps every tag inside the band with its stem under it, centered whenever there is room', () => {
    for (const bandPx of [288, 343, 1100]) {
      for (const tagPx of [30, 58, 120, 300]) {
        for (let pct = 0; pct <= 100; pct += 0.5) {
          const [left, right] = pulseBandTagSpanPx(pct, tagPx, bandPx)
          const stemX = (pct / 100) * bandPx
          const w = Math.min(tagPx, bandPx)
          expect(left).toBeGreaterThanOrEqual(0)
          expect(right).toBeLessThanOrEqual(bandPx + 1e-9)
          expect(right - left).toBeCloseTo(w)
          expect(stemX).toBeGreaterThanOrEqual(left - 1e-9)
          expect(stemX).toBeLessThanOrEqual(right + 1e-9)
          if (stemX >= w / 2 && stemX <= bandPx - w / 2) expect((left + right) / 2).toBeCloseTo(stemX)
        }
      }
    }
  })

  it('agrees with the box the band draws (the stagger reads the same spans the screen shows)', () => {
    // The CSS: an absolute box on `side`, min-width roomPct%, max-width 100%, its tag centered inside.
    const drawnLeft = (pct: number, tagPx: number, bandPx: number) => {
      const { side, roomPct } = pulseBandTagBox(pct)
      const w = Math.min(tagPx, bandPx)
      const boxW = Math.max((roomPct / 100) * bandPx, w)
      const boxLeft = side === 'left' ? 0 : bandPx - boxW
      return boxLeft + (boxW - w) / 2
    }
    for (const bandPx of [288, 343, 1100]) {
      for (const tagPx of [30, 58, 120, 400]) {
        for (let pct = 0; pct <= 100; pct += 0.25) {
          expect(drawnLeft(pct, tagPx, bandPx)).toBeCloseTo(pulseBandTagSpanPx(pct, tagPx, bandPx)[0])
        }
      }
    }
  })

  it('estimates a tag from its label, close to the measured pills', () => {
    // Measured on the phone band: a 3-letter tag 42px, a 7-letter one 62–64px.
    expect(estimatePulseBandTagPx('ALL')).toBeCloseTo(39.8)
    expect(estimatePulseBandTagPx('Mmmmmmm')).toBeCloseTo(66.2)
  })
})

describe('formatPulseMoney', () => {
  it('scales to K and M', () => {
    expect(formatPulseMoney(950)).toBe('$950')
    expect(formatPulseMoney(287000)).toBe('$287K')
    expect(formatPulseMoney(4230000)).toBe('$4.2M')
  })
})

describe('hidden-people view (buildPulsePeopleView + state helpers)', () => {
  const rows = (over?: { estName?: string }) =>
    buildPulsePersonRows(
      [
        bid({ id: 'a', value: 100, outcome: 'won', estId: 'u1', estName: 'Wendi' }),
        bid({ id: 'b', value: 200, outcome: 'won', estId: 'u2', estName: over?.estName ?? 'Bill' }),
      ],
      WEEK,
      2,
    )

  it('resolves a nameless ("—") person through the directory and default-hides archived people', () => {
    // u2's users join is RLS-hidden (archived): the bids row carries no name.
    const people = buildPulsePersonRows(
      [
        bid({ id: 'a', value: 100, outcome: 'won', estId: 'u1', estName: 'Wendi' }),
        { ...bid({ id: 'b', value: 200, outcome: 'won', estId: 'u2' }), estimator: null } as never,
      ],
      WEEK,
      2,
    )
    expect(people.find((p) => p.userId === 'u2')!.displayName).toBe('—')
    const directory = new Map([
      ['u1', { name: 'Wendi', archived: false }],
      ['u2', { name: 'Juan', archived: true }],
    ])
    const view = buildPulsePeopleView(people, directory, emptyPulseHiddenPeopleState())
    expect(view.visible.map((p) => p.displayName)).toEqual(['Wendi'])
    expect(view.hiddenChips).toEqual([{ userId: 'u2', label: 'Juan', archived: true }])
  })

  it('leaves people visible when the directory has not loaded yet', () => {
    const view = buildPulsePeopleView(rows(), new Map(), emptyPulseHiddenPeopleState())
    expect(view.visible.map((p) => p.displayName)).toEqual(['Bill', 'Wendi'])
    expect(view.hiddenChips).toEqual([])
  })

  it('hides explicit ids, shows archived only when explicitly shown, and round-trips the toggles', () => {
    const directory = new Map([
      ['u1', { name: 'Wendi', archived: false }],
      ['u2', { name: 'Juan', archived: true }],
    ])
    let state = emptyPulseHiddenPeopleState()
    state = withPulsePersonHidden(state, 'u1', false, true)
    let view = buildPulsePeopleView(rows(), directory, state)
    // u1 explicitly hidden; u2 default-hidden as archived (its bid-join name "Bill" wins for the label)
    expect(view.visible).toEqual([])
    expect(view.hiddenChips.map((c) => c.userId).sort()).toEqual(['u1', 'u2'])
    // un-hide u1, show archived u2
    state = withPulsePersonHidden(state, 'u1', false, false)
    state = withPulsePersonHidden(state, 'u2', true, false)
    view = buildPulsePeopleView(rows(), directory, state)
    expect(view.visible.map((p) => p.userId).sort()).toEqual(['u1', 'u2'])
    expect(view.hiddenChips).toEqual([])
    // re-hide the archived person: falls back to default-hidden, not the hidden list
    state = withPulsePersonHidden(state, 'u2', true, true)
    expect(state.hidden).toEqual([])
    expect(state.shownArchived).toEqual([])
  })

  it('withAllPulsePeopleShown clears hides and pins every archived chip visible', () => {
    const chips = [
      { userId: 'u1', label: 'Wendi', archived: false },
      { userId: 'u2', label: 'Juan', archived: true },
    ]
    const next = withAllPulsePeopleShown({ hidden: ['u1'], shownArchived: [] }, chips)
    expect(next).toEqual({ hidden: [], shownArchived: ['u2'] })
    // idempotent for already-shown archived ids
    expect(withAllPulsePeopleShown(next, chips)).toEqual(next)
  })

  it('parsePulseHiddenPeopleState survives junk and round-trips real state', () => {
    expect(parsePulseHiddenPeopleState(null)).toEqual({ hidden: [], shownArchived: [] })
    expect(parsePulseHiddenPeopleState('not json')).toEqual({ hidden: [], shownArchived: [] })
    expect(parsePulseHiddenPeopleState('{"hidden": "u1"}')).toEqual({ hidden: [], shownArchived: [] })
    expect(parsePulseHiddenPeopleState('{"hidden": ["u1", 3], "shownArchived": ["u2"]}')).toEqual({
      hidden: ['u1'],
      shownArchived: ['u2'],
    })
    const state = withPulsePersonHidden(emptyPulseHiddenPeopleState(), 'u9', false, true)
    expect(parsePulseHiddenPeopleState(JSON.stringify(state))).toEqual(state)
  })
})
