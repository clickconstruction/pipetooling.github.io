import { describe, expect, it } from 'vitest'
import type { BidWithBuilder } from '../../types/bidWithBuilder'
import { plainWordsFailures } from '../plainWords'
import { plainSentence } from '../valuesInPlace'
import { buildPulsePersonBreakdown, pulsePeopleWithReaderFirst, type PulseBreakdownRole } from './pulsePersonBreakdown'
import {
  PULSE_BREAKDOWN_FOLLOWS,
  PULSE_BREAKDOWN_GROUPS_HINT,
  pulseAgeRuleSentence,
  pulseBreakdownBidAge,
  pulseBreakdownBidSub,
  pulseBreakdownGroupCount,
  pulseBreakdownHasRolePick,
  pulseBreakdownLines,
  pulseBreakdownOpenGroup,
  pulseBreakdownRolePicks,
  pulsePct,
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
