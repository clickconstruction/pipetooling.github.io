import { describe, it, expect } from 'vitest'
import { buildHistory, peerStats, readReferences, type ReviewedValue } from './plumbingHistory'
import { canResearchPermits } from './permitResearch'
import type { UserRole } from '../../types/userRole'

const job = (id: string, bid_value: number, outcome = 'won') => ({
  id, project_name: 'Cafe renovation', bid_number: null, address: null, outcome, bid_date_sent: '2026-03-01', bid_value,
})
const ref = (id: string): ReviewedValue => ({ id, work: 'Remodel', category: 'Food & beverage', declared: 100000, source: 'Issued', number: 'Ref' + id })
const permit = { declared: 200000, number: 'ref', city: 'Example', day: null, stage: 'issued', confirmed: true }
describe('comparing plumbing bids', () => {
  it('limits the history door to the office and estimators across all roles', () => {
    const roles: UserRole[] = ['dev', 'estimator', 'master_technician', 'controller', 'assistant', 'subcontractor', 'helpers', 'primary', 'superintendent']
    expect(roles.filter(canResearchPermits)).toEqual(roles.slice(0, 5))
    expect(canResearchPermits(null)).toBe(false)
  })
  it('rejects malformed and duplicate private references', () => {
    const row = ref('one')
    expect(readReferences([row])).toEqual([row])
    for (const data of [null, [row, row], [{ ...row, declared: 0 }], [{ ...row, category: 'bad' }], [{ ...row, source: 'bad' }]]) {
      expect(() => readReferences(data)).toThrow()
    }
  })
  it('uses reviewed or confirmed values and the latest outcome, excluding self and unknowns', () => {
    const bids = [job('a', 4000), job('b', 6000, 'started_or_complete'), job('c', 9000, 'lost'), job('d', 12000, 'unknown'),
      job('e', 100001), { ...job('f', 2200), bid_date_sent: null }, { ...job('g', 5000, 'lost'), loss_category: 'no_bid' }, job('h', 4000)]
    const entries = new Map(bids.slice(0, -1).map(b => [b.id, null]))
    const refs = bids.map(b => ref(b.id))
    const { samples, profiles } = buildHistory(bids, entries, new Map(), refs)
    expect(profiles.has('h')).toBe(false)
    expect(samples).toHaveLength(3)
    expect(peerStats(samples, 'd', '', '', '', false, false)).toMatchObject({ wins: { median: 5, count: 2 }, losses: { median: 9, count: 1 } })
    expect(peerStats(samples, 'a', '', '', '', false, false).wins.median).toBe(6)
    expect(peerStats(samples, 'd', 'Refc', '', '', false, false).losses.median).toBeNull()
    expect(buildHistory([job('a', 4000, 'lost')], entries, new Map(), refs).samples[0]?.won).toBe(false)
  })
  it('never admits suggested matches, rejected references, repeated filings or excluded trades', () => {
    const bids = [job('a', 4000)]
    const pairs = new Map([['a', permit]])
    expect(buildHistory(bids, pairs, new Map(), [ref('a')]).samples[0]?.share).toBe(2)
    expect(buildHistory(bids, new Map([['a', { ...permit, confirmed: false }]]), new Map(), []).samples).toHaveLength(0)
    expect(buildHistory(bids, new Map([['a', null]]), new Map([['a|town|p|building', { answer: 'not_this_job', by: '', at: '' }]]), [ref('a')]).samples).toHaveLength(0)
    expect(buildHistory([...bids, job('b', 4000)], pairs.set('b', permit), new Map(), []).samples).toHaveLength(0)
    expect(buildHistory(bids, new Map(), new Map(), [ref('a')]).profiles.size).toBe(0)
  })
  it('applies both filters, source checks and the five-win warning threshold', () => {
    const samples = [1, 2, 3, 4, 6, 9].map((share, i) => ({ id: String(i), key: 'r' + i, work: 'New', category: 'Retail & fuel',
      source: i === 0 ? 'Application' : 'Issued', won: i < 5, gcLost: i === 5, share }))
    const all = peerStats(samples, 'new', '', '', 'New', false, false)
    expect(all.wins).toEqual({ median: 3, count: 5, upper: 4 })
    expect(all.counts).toEqual([5, 1, 0])
    expect(peerStats(samples, 'new', '', '', '', true, true)).toMatchObject({ wins: { upper: null }, losses: { count: 0 } })
    expect(peerStats(samples, 'new', '', 'Other', 'New', false, false).wins.count).toBe(0)
  })
})
