import { describe, expect, it } from 'vitest'
import { makeJob } from '../../test/renderSmokeMocks'
import { claimAccounts, claimChoices, matchesReview, type ClaimListing } from './claimJobs'
import type { LegalMatterRow } from './legalMatters'

describe('reviewed jobs in a claim', () => {
  const auto = makeJob({ id: 'a', customer_id: 'client', gc_customer_id: null })
  const other = makeJob({ id: 'b', customer_id: 'different', gc_customer_id: null })
  const related = makeJob({ id: 'c', gc_customer_id: 'client', customer_id: 'site-owner' })
  const manual = { payer_key: 'c:client', payer_name: 'Example', claim_job_ids: ['c'] } as LegalMatterRow
  it('keeps automatic accounts, replaces one payer, and never counts evidence jobs', () => {
    expect(claimAccounts([auto, other], [], [], []).active).toEqual([auto, other])
    expect(claimAccounts([auto, other], [], [manual], [related]).active).toEqual([other, related])
    expect(claimAccounts([], [], [manual], [related]).active).toEqual([related])
  })
  it('does not quietly substitute Collections after a missing, repeated or changed job', () => {
    expect(claimAccounts([], [], [manual], [{ ...related, uncollectible_at: '2026-01-01' }]).active).toEqual([])
    for (const bad of [[], ['a', 'c'], ['a', 'a'], ['b']]) {
      const result = claimAccounts([auto, other], [], [{ ...manual, claim_job_ids: bad }], [])
      expect(result.active).toEqual([other])
      expect(result.missing).toEqual(['Example'])
    }
  })
  it('calculates only claim balances in cents and checks all three sets in the server preview', () => {
    const list = { jobs: [
      { id: 'a', role: 'claim', balance: 1.12, preserved: true },
      { id: 'b', role: 'exclude', balance: 0.14 },
      { id: 'c', role: 'exclude', balance: 90 },
    ] } as ClaimListing
    const chosen = claimChoices(list, { b: 'claim', c: 'evidence' })
    expect(chosen.after).toBe(1.26)
    const plan = { claim_ids: ['b', 'a'], evidence_ids: ['c'], added_ids: ['b', 'c'], balance: 1.26, plan_hash: 'ok' }
    expect(matchesReview(chosen, plan)).toBe(true)
    for (const diff of [{ claim_ids: ['a'] }, { evidence_ids: ['a'] }, { added_ids: [] }, { balance: 1.27 }]) {
      expect(matchesReview(chosen, { ...plan, ...diff })).toBe(false)
    }
  })
})
