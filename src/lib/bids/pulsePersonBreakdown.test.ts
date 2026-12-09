import { describe, expect, it } from 'vitest'
import type { BidWithBuilder } from '../../types/bidWithBuilder'
import { ymdAddDays } from '../../utils/dateUtils'
import { buildPulsePersonRows } from './estimatingPulse'
import {
  buildPulsePersonBreakdown,
  foldPulseGcRows,
  PULSE_BREAKDOWN_GCS_SHOWN,
  pulseRatesSum,
  pulseBidGc,
  pulseLostShareAt,
  pulseRatesOf,
  PULSE_BREAKDOWN_NO_GC_KEY,
  PULSE_BREAKDOWN_OLD_DAYS,
  type PulseBreakdownRole,
} from './pulsePersonBreakdown'

// Every name and figure here is made up.
const TODAY = '2026-12-08'
// 2026-12-06 is a Sunday, the company week that holds TODAY.
const WEEK = '2026-12-06'
const ME = 'u-avery'
const OTHER = 'u-blake'

function bid(over: {
  id: string
  sent?: string | null
  value?: number | null
  outcome?: string | null
  estId?: string | null
  amId?: string | null
  customer?: { id: string; name: string } | null
  gc?: { id: string; name: string } | null
}): BidWithBuilder {
  return {
    id: over.id,
    bid_date_sent: over.sent === null ? null : (over.sent ?? '2026-12-01'),
    bid_value: over.value === undefined ? 100_000 : over.value,
    outcome: over.outcome ?? null,
    estimator_id: over.estId ?? null,
    estimator: over.estId ? { name: 'Est', email: 'e@example.com' } : null,
    account_manager_id: over.amId ?? null,
    account_manager: over.amId ? { name: 'Am', email: 'a@example.com' } : null,
    customers: over.customer ?? null,
    bids_gc_builders: over.gc ?? null,
  } as unknown as BidWithBuilder
}

const read = (bids: BidWithBuilder[], role: PulseBreakdownRole = 'both', userId = ME) =>
  buildPulsePersonBreakdown({ bids, userId, role, todayYmd: TODAY, currentWeekStart: WEEK, windowWeeks: 26 })

const NORTHGATE = { id: 'c-1', name: 'Northgate Builders' }
const CEDAR = { id: 'c-2', name: 'Cedar and Stone' }

describe('buildPulsePersonBreakdown: whose bids', () => {
  const bids = [
    bid({ id: 'a', value: 100_000, outcome: 'won', estId: ME, amId: ME }),
    bid({ id: 'b', value: 50_000, outcome: 'lost', estId: ME, amId: OTHER }),
    bid({ id: 'c', value: 20_000, estId: OTHER, amId: ME }),
    bid({ id: 'd', value: 70_000, outcome: 'won', estId: OTHER }),
    bid({ id: 'unsent', sent: null, estId: ME }),
  ]

  it('counts a bid held in both roles once, and says how each bid is held', () => {
    const both = read(bids)
    expect(both.touched).toEqual({ count: 3, usd: 170_000 })
    expect(both.roleCounts).toEqual({ both: 3, est: 2, am: 2 })
    const held = Object.fromEntries(both.groups.flatMap((g) => g.bids).map((b) => [b.bidId, b.heldAs]))
    expect(held).toEqual({ a: 'both', b: 'est', c: 'am' })
  })

  it('reads one role when asked, and leaves an unsent bid out', () => {
    expect(read(bids, 'est').touched).toEqual({ count: 2, usd: 150_000 })
    expect(read(bids, 'am').touched).toEqual({ count: 2, usd: 120_000 })
    expect(read(bids).groups.flatMap((g) => g.bids).some((b) => b.bidId === 'unsent')).toBe(false)
  })

  it('agrees with the card: the header under both roles, each role line under its role', () => {
    const card = buildPulsePersonRows(bids, WEEK, 26).find((p) => p.userId === ME)
    expect(card).toBeDefined()
    const both = read(bids)
    expect(both.touched).toEqual({ count: card?.touchedCount, usd: card?.touchedDollars })
    const est = read(bids, 'est')
    expect(est.rates.won.count).toBe(card?.estimator?.wonCount)
    expect(est.rates.lost.count).toBe(card?.estimator?.lostCount)
    expect(est.rates.waiting.count).toBe(card?.estimator?.waitingCount)
    expect(est.touched.usd).toBe(card?.estimator?.sentDollars)
    const am = read(bids, 'am')
    expect(am.rates.won.count).toBe(card?.accountManager?.wonCount)
    expect(am.rates.waiting.count).toBe(card?.accountManager?.waitingCount)
    expect(am.touched.usd).toBe(card?.accountManager?.sentDollars)
  })

  it('reads the company over every sent bid, whoever holds it', () => {
    const company = read(bids).company
    expect(company.won).toEqual({ count: 2, usd: 170_000 })
    expect(company.lost).toEqual({ count: 1, usd: 50_000 })
    expect(company.waiting).toEqual({ count: 1, usd: 20_000 })
  })

  it('answers a person with no bids with empty groups and no rate', () => {
    const none = read(bids, 'both', 'u-nobody')
    expect(none.touched).toEqual({ count: 0, usd: 0 })
    expect(none.groups.map((g) => g.count)).toEqual([0, 0, 0, 0])
    expect(none.rates.byCount).toBeNull()
    expect(none.rates.withAge).toBeNull()
    expect(none.gcs).toEqual([])
    expect(none.weeks).toHaveLength(26)
  })
})

describe('buildPulsePersonBreakdown: the groups and the age rule', () => {
  const sentDaysAgo = (n: number): string => ymdAddDays(TODAY, -n)
  const bids = [
    bid({ id: 'won', value: 60_000, outcome: 'started_or_complete', estId: ME, sent: sentDaysAgo(200) }),
    bid({ id: 'lost', value: 40_000, outcome: 'lost', estId: ME, sent: sentDaysAgo(300) }),
    bid({ id: 'd89', value: 10_000, estId: ME, sent: sentDaysAgo(89) }),
    bid({ id: 'd90', value: 20_000, estId: ME, sent: sentDaysAgo(90) }),
    bid({ id: 'd179', value: 30_000, estId: ME, sent: sentDaysAgo(179) }),
    bid({ id: 'd180', value: 100_000, estId: ME, sent: sentDaysAgo(180) }),
  ]
  const out = read(bids)
  const group = (id: string) => out.groups.find((g) => g.id === id)

  it('starts the old group at the youngest age the rule counts', () => {
    expect(PULSE_BREAKDOWN_OLD_DAYS).toBe(90)
    expect(pulseLostShareAt(89)).toBe(0)
    expect(pulseLostShareAt(90)).toBe(0.5)
    expect(pulseLostShareAt(179)).toBe(0.5)
    expect(pulseLostShareAt(180)).toBe(0.95)
  })

  it('puts each bid in one group, a started bid with the won ones', () => {
    expect(group('won')?.bids.map((b) => b.bidId)).toEqual(['won'])
    expect(group('lost')?.bids.map((b) => b.bidId)).toEqual(['lost'])
    expect(group('waiting')?.bids.map((b) => b.bidId)).toEqual(['d89'])
    // The list to chase reads oldest first.
    expect(group('waitingOld')?.bids.map((b) => b.bidId)).toEqual(['d180', 'd179', 'd90'])
    expect(group('waitingOld')).toMatchObject({ count: 3, usd: 150_000 })
    expect(out.groups.reduce((n, g) => n + g.count, 0)).toBe(out.touched.count)
    expect(out.groups.reduce((n, g) => n + g.usd, 0)).toBe(out.touched.usd)
  })

  it('never ages a marked bid, and gives a waiting one its share and its days', () => {
    expect(group('won')?.bids[0]).toMatchObject({ ageDays: 200, lostShare: 0 })
    expect(group('lost')?.bids[0]).toMatchObject({ lostShare: 0 })
    expect(group('waitingOld')?.bids.map((b) => [b.ageDays, b.lostShare])).toEqual([[180, 0.95], [179, 0.5], [90, 0.5]])
  })

  it('keeps the card’s rate and sets the rate with age beside it', () => {
    expect(out.rates.byCount).toBe(0.5)
    expect(out.rates.byUsd).toBe(0.6)
    // 20,000 and 30,000 at half, 100,000 at 95%.
    expect(out.rates.agedLostUsd).toBe(120_000)
    expect(out.rates.withAge).toBeCloseTo(60_000 / 220_000, 10)
    expect(out.rates.smallSample).toBe(true)
  })

  it('reads a bid dated after today as sent today', () => {
    const ahead = read([bid({ id: 'ahead', estId: ME, sent: ymdAddDays(TODAY, 3) })])
    expect(ahead.groups.find((g) => g.id === 'waiting')?.bids[0]).toMatchObject({ ageDays: 0, lostShare: 0 })
  })
})

describe('buildPulsePersonBreakdown: by size and by GC, against the company', () => {
  const bids = [
    bid({ id: 's1', value: 5_000, outcome: 'won', estId: ME, customer: NORTHGATE }),
    bid({ id: 's2', value: 5_000, outcome: 'lost', estId: OTHER, customer: NORTHGATE }),
    bid({ id: 's3', value: 15_000, outcome: 'lost', estId: OTHER, customer: NORTHGATE }),
    bid({ id: 'm1', value: 20_000, estId: ME, customer: CEDAR }),
    bid({ id: 'm2', value: 30_000, outcome: 'won', estId: OTHER, customer: CEDAR }),
    bid({ id: 'l1', value: 200_000, outcome: 'lost', estId: ME, customer: NORTHGATE, sent: '2026-11-03' }),
    bid({ id: 'zero', value: 0, outcome: 'won', estId: ME, gc: { id: 'g-9', name: 'Harbor Line Construction' } }),
    bid({ id: 'bare', value: null, estId: ME }),
  ]
  const out = read(bids)

  it('draws the Bridge’s four sizes, a size with nothing of hers included', () => {
    expect(out.sizes.map((s) => s.label)).toEqual(['Under $10k', '$10k to $50k', '$50k to $500k', 'Over $500k'])
    const [small, mid, large, giant] = out.sizes
    expect(small?.person.byUsd).toBe(1)
    expect(small?.companyByUsd).toBe(0.5)
    // Hers in this size is one waiting bid: no rate for her, and the company's own.
    expect(mid?.person.byUsd).toBeNull()
    expect(mid?.person.waiting).toEqual({ count: 1, usd: 20_000 })
    expect(mid?.companyByUsd).toBeCloseTo(30_000 / 45_000, 10)
    expect(large?.person.byUsd).toBe(0)
    expect(giant?.person).toMatchObject({ byUsd: null, smallSample: true })
    expect(giant?.companyByUsd).toBeNull()
  })

  it('leaves a bid with no dollars out of every size, and still counts it in the groups', () => {
    const inSizes = out.sizes.reduce((n, s) => n + s.person.won.count + s.person.lost.count + s.person.waiting.count, 0)
    expect(inSizes).toBe(3)
    expect(out.touched.count).toBe(5)
  })

  it('lists her GCs busiest first, with the company’s rate by count beside hers', () => {
    expect(out.gcs.map((g) => [g.label, g.sent])).toEqual([
      ['Northgate Builders', 2],
      ['Cedar and Stone', 1],
      ['Harbor Line Construction', 1],
      ['No GC named', 1],
    ])
    const northgate = out.gcs[0]
    expect(northgate?.person.byCount).toBe(0.5)
    expect(northgate?.companyByCount).toBe(0.25)
    // Newest first.
    expect(northgate?.bidIds).toEqual(['s1', 'l1'])
    expect(out.gcs[1]?.person.byCount).toBeNull()
    expect(out.gcs[1]?.companyByCount).toBe(1)
  })

  it('names a GC by its customer, else by its older GC row, else as none', () => {
    expect(pulseBidGc(bid({ id: 'x', customer: NORTHGATE, gc: { id: 'g-1', name: 'Old name' } }))).toEqual({ gcKey: 'c:c-1', label: 'Northgate Builders' })
    expect(pulseBidGc(bid({ id: 'x', gc: { id: 'g-1', name: ' Old name ' } }))).toEqual({ gcKey: 'g:g-1', label: 'Old name' })
    expect(pulseBidGc(bid({ id: 'x', customer: { id: 'c-3', name: '  ' } })).gcKey).toBe(PULSE_BREAKDOWN_NO_GC_KEY)
  })
})

describe('buildPulsePersonBreakdown: the weeks', () => {
  it('gives every week of the window, oldest first, and leaves an older bid in its group alone', () => {
    const bids = [
      bid({ id: 'now', value: 10_000, outcome: 'won', estId: ME, sent: '2026-12-07' }),
      bid({ id: 'now2', value: 5_000, estId: ME, sent: '2026-12-06' }),
      bid({ id: 'last', value: 7_000, outcome: 'lost', estId: ME, sent: '2026-12-05' }),
      bid({ id: 'old', value: 9_000, outcome: 'lost', estId: ME, sent: '2025-01-15' }),
      bid({ id: 'theirs', value: 99_000, outcome: 'won', estId: OTHER, sent: '2026-12-07' }),
    ]
    const out = read(bids)
    expect(out.weeks).toHaveLength(26)
    expect(out.weeks[0]?.weekStart).toBe(ymdAddDays(WEEK, -7 * 25))
    expect(out.weeks[25]).toEqual({ weekStart: WEEK, wonUsd: 10_000, waitUsd: 5_000, lostUsd: 0, bidIds: ['now', 'now2'] })
    expect(out.weeks[24]).toMatchObject({ wonUsd: 0, lostUsd: 7_000, bidIds: ['last'] })
    expect(out.weeks.flatMap((w) => w.bidIds)).not.toContain('old')
    expect(out.groups.find((g) => g.id === 'lost')?.bids.map((b) => b.bidId)).toEqual(['last', 'old'])
  })
})

describe('pulseRatesOf', () => {
  it('marks a small sample under five decided bids and not at five', () => {
    const decided = (n: number) => Array.from({ length: n }, () => ({ usd: 1_000, outcome: 'won' as const, lostShare: 0 }))
    expect(pulseRatesOf(decided(4)).smallSample).toBe(true)
    expect(pulseRatesOf(decided(5)).smallSample).toBe(false)
  })
})

describe('the GC rows, folded', () => {
  // Eight GCs. GC n holds n of her bids, so the busiest is GC 8. Her first bid with each is won, the rest wait.
  // Blake holds one lost bid with each GC, so the company's rate with a GC is one won of two marked.
  const bids: BidWithBuilder[] = []
  for (let n = 1; n <= 8; n++) {
    const customer = { id: `c-${n}`, name: `GC ${n}` }
    for (let k = 0; k < n; k++) bids.push(bid({ id: `m-${n}-${k}`, outcome: k === 0 ? 'won' : null, estId: ME, customer }))
    bids.push(bid({ id: `o-${n}`, outcome: 'lost', estId: OTHER, customer }))
  }
  const out = read(bids)

  it('carries the company’s bids with a GC beside her own', () => {
    const busiest = out.gcs[0]
    expect([busiest?.label, busiest?.sent]).toEqual(['GC 8', 8])
    expect(busiest?.company.won.count).toBe(1)
    expect(busiest?.company.lost.count).toBe(1)
    expect(busiest?.company.waiting.count).toBe(7)
    expect(busiest?.companyByCount).toBe(0.5)
  })

  it('keeps the busiest few and adds the rest up into one row', () => {
    const fold = foldPulseGcRows(out.gcs)
    expect(fold.shown.map((g) => g.label)).toEqual(['GC 8', 'GC 7', 'GC 6', 'GC 5', 'GC 4'])
    expect(fold.shown).toHaveLength(PULSE_BREAKDOWN_GCS_SHOWN)
    expect(fold.rest?.gcCount).toBe(3)
    expect(fold.rest?.rows.map((g) => g.label)).toEqual(['GC 3', 'GC 2', 'GC 1'])
    // 3 + 2 + 1 bids: three won, three waiting, none lost.
    expect(fold.rest?.sent).toBe(6)
    expect(fold.rest?.person.won.count).toBe(3)
    expect(fold.rest?.person.lost.count).toBe(0)
    expect(fold.rest?.person.waiting.count).toBe(3)
    expect(fold.rest?.person.byCount).toBe(1)
    expect(fold.rest?.person.smallSample).toBe(true)
    // The company: her three wins and Blake's three losses.
    expect(fold.rest?.companyByCount).toBe(0.5)
    // Finding 1075: the row keeps the company's tallies, so its rate can say when its sample is small. Six marked is not.
    expect(fold.rest?.company.byCount).toBe(0.5)
    expect(fold.rest?.company.smallSample).toBe(false)
  })

  it('folds nothing when one GC or none is past the few', () => {
    expect(foldPulseGcRows(out.gcs.slice(0, 6)).rest).toBeNull()
    expect(foldPulseGcRows(out.gcs.slice(0, 6)).shown).toHaveLength(6)
    expect(foldPulseGcRows(out.gcs.slice(0, 7)).rest?.gcCount).toBe(2)
    expect(foldPulseGcRows([])).toEqual({ shown: [], rest: null })
    expect(foldPulseGcRows(out.gcs, 2).rest?.gcCount).toBe(6)
  })

  it('adds sets of bids up as the bids themselves would read', () => {
    const whole = out.rates
    const sum = pulseRatesSum(out.gcs.map((g) => g.person))
    expect(sum).toEqual(whole)
    expect(pulseRatesSum([])).toEqual(pulseRatesOf([]))
  })
})
