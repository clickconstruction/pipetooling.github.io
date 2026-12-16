import { describe, expect, it } from 'vitest'
import { LOT_FAILURE_REST_MS, LOTS_A_RUN, LOTS_RULE, lotsTally, lotsToAsk, lotWaits, type KeptLot, type LotTarget } from './lotsAhead'

const NOW = Date.parse('2026-12-09T11:45:00Z')
const ago = (ms: number): string => new Date(NOW - ms).toISOString()
const target = (n: number, key: string | null = `san antonio|${n} main st`): LotTarget => ({ permitId: `p${n}`, key })
const found = (): KeptLot => ({ found: true, error: null, lookedUpAt: ago(40 * 24 * 60 * 60 * 1000) })
const noParcel = (): KeptLot => ({ found: false, error: null, lookedUpAt: ago(30 * 24 * 60 * 60 * 1000) })
const failed = (msAgo: number): KeptLot => ({ found: false, error: 'the county answered 503: {}', lookedUpAt: ago(msAgo) })

describe('lotWaits', () => {
  it('asks a lot nobody has opened', () => {
    expect(lotWaits(undefined, NOW)).toBe(true)
    expect(lotWaits(null, NOW)).toBe(true)
  })

  it('leaves a kept record alone however old it is: the press decides when it is asked again', () => {
    expect(lotWaits(found(), NOW)).toBe(false)
  })

  it("leaves the county's no parcel alone too", () => {
    expect(lotWaits(noParcel(), NOW)).toBe(false)
  })

  it('asks a failed lot again once it has rested, and not before', () => {
    expect(lotWaits(failed(LOT_FAILURE_REST_MS - 1), NOW)).toBe(false)
    expect(lotWaits(failed(LOT_FAILURE_REST_MS), NOW)).toBe(true)
    expect(lotWaits(failed(24 * 60 * 60 * 1000), NOW)).toBe(true)
  })

  it('asks a failed lot whose time cannot be read', () => {
    expect(lotWaits({ found: false, error: 'boom', lookedUpAt: 'not a time' }, NOW)).toBe(true)
  })
})

describe('lotsToAsk', () => {
  it('keeps the order it was given, first band first', () => {
    const plan = lotsToAsk([target(1), target(2), target(3)], new Map(), NOW)
    expect(plan.ask.map((t) => t.permitId)).toEqual(['p1', 'p2', 'p3'])
    expect(plan.waiting).toBe(0)
  })

  it('asks one lot once when two permits share its address, under the first permit', () => {
    const plan = lotsToAsk([target(1, 'austin|5 oak ave'), target(2, 'austin|5 oak ave'), target(3)], new Map(), NOW)
    expect(plan.ask.map((t) => t.permitId)).toEqual(['p1', 'p3'])
  })

  it('passes by a permit with no address to ask by, and does not count it as waiting', () => {
    const plan = lotsToAsk([target(1, null), target(2, ''), target(3)], new Map(), NOW)
    expect(plan.ask.map((t) => t.permitId)).toEqual(['p3'])
    expect(plan.waiting).toBe(0)
  })

  it('leaves out every lot with a kept answer and keeps a rested failure', () => {
    const kept = new Map<string, KeptLot>([
      ['k1', found()],
      ['k2', noParcel()],
      ['k3', failed(2 * LOT_FAILURE_REST_MS)],
      ['k4', failed(1000)],
    ])
    const plan = lotsToAsk([target(1, 'k1'), target(2, 'k2'), target(3, 'k3'), target(4, 'k4'), target(5, 'k5')], kept, NOW)
    expect(plan.ask.map((t) => t.permitId)).toEqual(['p3', 'p5'])
    expect(plan.waiting).toBe(0)
  })

  it('stops at the cap and says how many wait past it', () => {
    const targets = Array.from({ length: LOTS_A_RUN + 7 }, (_, i) => target(i))
    const plan = lotsToAsk(targets, new Map(), NOW)
    expect(plan.ask).toHaveLength(LOTS_A_RUN)
    expect(plan.ask[0]?.permitId).toBe('p0')
    expect(plan.waiting).toBe(7)
  })

  it('takes another cap, and a cap of nothing asks nothing', () => {
    const targets = [target(1), target(2), target(3)]
    expect(lotsToAsk(targets, new Map(), NOW, { ...LOTS_RULE, cap: 2 })).toEqual({ ask: [target(1), target(2)], waiting: 1 })
    expect(lotsToAsk(targets, new Map(), NOW, { ...LOTS_RULE, cap: 0 })).toEqual({ ask: [], waiting: 3 })
    expect(lotsToAsk(targets, new Map(), NOW, { ...LOTS_RULE, cap: -4 })).toEqual({ ask: [], waiting: 3 })
  })
})

describe('lotsTally', () => {
  const plan = { ask: [target(1), target(2), target(3), target(4)], waiting: 10 }

  it('counts what the county held, and leaves its no parcel out of the wait', () => {
    const tally = lotsTally(plan, [
      { found: true, error: null },
      { found: false, error: null },
      { found: true, error: null },
      { found: true, error: null },
    ])
    expect(tally).toEqual({ asked: 4, found: 3, waiting: 10 })
  })

  it('counts a run that ran out of time: the rest of its list waits', () => {
    expect(lotsTally(plan, [{ found: true, error: null }])).toEqual({ asked: 1, found: 1, waiting: 13 })
    expect(lotsTally(plan, [])).toEqual({ asked: 0, found: 0, waiting: 14 })
  })

  it('counts a failed asking as waiting, since the next run asks it again', () => {
    const tally = lotsTally(plan, [
      { found: true, error: null },
      { found: false, error: 'the county answered 503: {}' },
      { found: false, error: null },
      { found: false, error: 'fetch failed' },
    ])
    expect(tally).toEqual({ asked: 4, found: 1, waiting: 12 })
  })

  it('never counts more answers than the plan asked for', () => {
    const short = { ask: [target(1)], waiting: 0 }
    expect(lotsTally(short, [{ found: true, error: null }, { found: true, error: null }])).toEqual({ asked: 1, found: 1, waiting: 0 })
  })
})
