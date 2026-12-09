import { beforeEach, describe, expect, it, vi } from 'vitest'

const answer = vi.hoisted(() => ({ data: null as unknown, error: null as unknown, calls: [] as Array<[string, ...unknown[]]> }))

vi.mock('../supabase', () => {
  const chain: Record<string, unknown> = {}
  for (const verb of ['select', 'eq', 'order']) {
    chain[verb] = (...args: unknown[]) => {
      answer.calls.push([verb, ...args])
      return chain
    }
  }
  chain.then = (resolve: (v: unknown) => unknown) => resolve({ data: answer.data, error: answer.error })
  return { supabase: { from: (table: string) => (answer.calls.push(['from', table]), chain) } }
})

import { loadJobSignedSourceEstimate } from './jobSignedSourceEstimateIo'

const row = (over: Record<string, unknown>) => ({ line_items_snapshot: [], total_cents: 0, acceptor_consented_at: null, doc_kind: 'estimate', created_at: '2026-11-01T15:00:00Z', estimate_number: 1, ...over })

beforeEach(() => {
  answer.data = null
  answer.error = null
  answer.calls = []
})

describe('loadJobSignedSourceEstimate', () => {
  it('asks for the signed rows that point at the job', async () => {
    await loadJobSignedSourceEstimate('job-1')
    expect(answer.calls).toContainEqual(['from', 'estimates'])
    expect(answer.calls).toContainEqual(['eq', 'job_ledger_id', 'job-1'])
    expect(answer.calls).toContainEqual(['eq', 'status', 'customer_accepted'])
  })

  it('takes the estimate the job was made from, though a signed change order on the job is older', async () => {
    answer.data = [
      row({ doc_kind: 'change_order', created_at: '2026-10-01T15:00:00Z', estimate_number: 300, total_cents: 624000 }),
      row({ doc_kind: 'estimate', created_at: '2026-10-20T15:00:00Z', estimate_number: 310, total_cents: 18450000 }),
      row({ doc_kind: 'change_order', created_at: '2026-11-05T15:00:00Z', estimate_number: 320, total_cents: 465000 }),
    ]
    expect((await loadJobSignedSourceEstimate('job-1'))?.total_cents).toBe(18450000)
  })

  it('takes the oldest change order on a job made from a change order', async () => {
    answer.data = [
      row({ doc_kind: 'change_order', created_at: '2026-11-05T15:00:00Z', estimate_number: 320, total_cents: 465000 }),
      row({ doc_kind: 'change_order', created_at: '2026-10-01T15:00:00Z', estimate_number: 300, total_cents: 624000 }),
    ]
    expect((await loadJobSignedSourceEstimate('job-1'))?.total_cents).toBe(624000)
  })

  it('answers null for a job with no signed row, and for a read that fails', async () => {
    expect(await loadJobSignedSourceEstimate('job-1')).toBeNull()
    answer.data = [row({})]
    answer.error = { message: 'permission denied' }
    expect(await loadJobSignedSourceEstimate('job-1')).toBeNull()
  })
})
