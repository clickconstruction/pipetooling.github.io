import { describe, expect, it } from 'vitest'
import { canReadDecisions, comparisons, matchingStrategy, priceTarget, type DecisionSummary } from './priceDecisions'
import type { ShadowRunRow } from './shadowStory'
describe('estimate history', () => {
  it('limits private decisions to the five pricing roles', () => {
    for (const r of ['estimator', 'dev', 'master_technician', 'assistant', 'controller'])
      expect(canReadDecisions(r)).toBe(true)
    for (const r of ['superintendent', 'subcontractor', 'primary', 'helpers', ''])
      expect(canReadDecisions(r)).toBe(false)
  })
  it('offers a dollar change, percent change or exact total without changing the grid', () => {
    expect(priceTarget(1000, 'Percent', '-5.25')).toBe(947.5)
    expect(priceTarget(1000, 'Amount', '+125.45')).toBe(1125.45)
    expect(priceTarget(1000, 'Final price', '$1,005')).toBe(1005)
    for (const v of ['', '-8', '0', '1,00', '1e6', '1.003', 'Infinity'])
      expect(priceTarget(10, 'Final price', v)).toBeNull()
  })
  it('leaves amounts sealed and never attaches a reused number over a reference id', () => {
    const bid = { id: 'a', bid_number: '300' }
    const run = {
      reference_bid_id: 'a',
      reference_bid_number: '300',
      status: 'scored',
      locked_total: 15000,
      reference_value: 12500,
    } as ShadowRunRow
    expect(comparisons([run], bid, false)[0]?.amount).toBe(null)
    expect(comparisons([{ ...run, status: 'locked' }], bid, true)[0]?.amount).toBe(null)
    expect(comparisons([{ ...run, reference_bid_id: 'b' }], bid, true)).toHaveLength(0)
    expect(comparisons([{ ...run, reference_bid_id: null }, run], bid, true).map((x) => x.amount)).toEqual([
      15000, 15000,
    ])
  })
  it('does not attribute a different amount, draft or later revisit to a result', () => {
    const d: DecisionSummary = {
      bid_id: '1',
      previous_sent_on: null,
      strategy: 'Risk premium',
      target_amount: 5000,
      recorded_at: '2026-05-03T15:00:00Z',
    }
    const entries: DecisionSummary[] = [{ ...d, strategy: 'Courtesy bid', recorded_at: '2026-05-09T15:00:00Z' }, d]
    expect(matchingStrategy([{ ...d, previous_sent_on: '2026-05-03' }], '2026-05-03', 5000)).toBeNull()
    expect(matchingStrategy(entries, null, 5000)).toBeNull()
    expect(matchingStrategy(entries, '2026-05-04', 4900)).toBeNull()
    expect(matchingStrategy(entries, '2026-05-04', 5000)).toBe('Risk premium')
  })
})
