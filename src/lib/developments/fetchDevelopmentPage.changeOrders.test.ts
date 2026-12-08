import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * The read of the change orders on a site's bids and jobs (punch list #491, PR 5), against a client that answers
 * like PostgREST. It asks `estimates` for change orders alone, three ways, in slices. A row two reads bring is
 * kept once. A failure hands back no row and its reason, never a throw, so the page stands without the look.
 */
type Step = { name: string; args: unknown[] }
type Call = { table: string; steps: Step[] }
type Answer = { data: unknown[] | null; error: { message: string; code?: string } | null }

const state: { calls: Call[]; answer: (call: Call) => Answer } = { calls: [], answer: () => ({ data: [], error: null }) }

vi.mock('../supabase', () => {
  const builder = (call: Call) => {
    const b: Record<string, unknown> = {}
    for (const m of ['select', 'eq', 'in', 'order', 'limit']) {
      b[m] = (...args: unknown[]) => {
        call.steps.push({ name: m, args })
        return b
      }
    }
    b.then = (ok: (v: Answer) => unknown, err?: (e: unknown) => unknown) =>
      Promise.resolve()
        .then(() => state.answer(call))
        .then(ok, err)
    return b
  }
  return {
    supabase: {
      from: (table: string) => {
        const call: Call = { table, steps: [] }
        state.calls.push(call)
        return builder(call)
      },
    },
  }
})

import { changeOrderMarkerJobId, readSiteChangeOrders } from './fetchDevelopmentPage'

const step = (call: Call, name: string) => call.steps.filter((s) => s.name === name).map((s) => s.args)
const ids = (prefix: string, n: number) => Array.from({ length: n }, (_, i) => `${prefix}${i}`)

beforeEach(() => {
  state.calls = []
  state.answer = () => ({ data: [], error: null })
})

describe('changeOrderMarkerJobId: the job the field’s write-up named', () => {
  it('reads the job’s id off the marker', () => {
    expect(changeOrderMarkerJobId({ started_at: '2026-12-01T10:00:00Z', job: { id: 'j1', hcp: '956', name: 'Lot 4', address: '', customer_id: null } })).toBe('j1')
  })
  it('is null on an office-made change order and on a marker with no job', () => {
    expect(changeOrderMarkerJobId(null)).toBeNull()
    expect(changeOrderMarkerJobId({ started_at: '2026-12-01T10:00:00Z', job: null })).toBeNull()
    expect(changeOrderMarkerJobId({ job: { id: '' } })).toBeNull()
    expect(changeOrderMarkerJobId(['j1'])).toBeNull()
  })
})

describe('readSiteChangeOrders: the change orders on the site’s bids and jobs', () => {
  it('asks for nothing when the site has no bid and no job', async () => {
    expect(await readSiteChangeOrders([], [])).toEqual({ rows: [], error: null })
    expect(state.calls).toEqual([])
  })

  it('reads change orders alone, by the bid, by the job and by the job the field named', async () => {
    await readSiteChangeOrders(['b1'], ['j1', 'j2'])
    expect(state.calls.map((c) => c.table)).toEqual(['estimates', 'estimates', 'estimates'])
    for (const c of state.calls) expect(step(c, 'eq')).toEqual([['doc_kind', 'change_order']])
    expect(state.calls.map((c) => step(c, 'in')[0])).toEqual([
      ['bid_id', ['b1']],
      ['job_ledger_id', ['j1', 'j2']],
      ['field_write_up->job->>id', ['j1', 'j2']],
    ])
  })

  it('keeps a row once when two reads bring it, and hands on the field’s job in place of the marker', async () => {
    state.answer = (call) => {
      const [column] = step(call, 'in')[0] as [string]
      if (column === 'bid_id') return { data: [{ id: 'co1', bid_id: 'b1', job_ledger_id: 'j1', created_by: 'u1', field_write_up: null }], error: null }
      if (column === 'job_ledger_id') return { data: [{ id: 'co1', bid_id: 'b1', job_ledger_id: 'j1', created_by: 'u1', field_write_up: null }], error: null }
      return { data: [{ id: 'co2', bid_id: null, job_ledger_id: null, created_by: null, field_write_up: { started_at: '2026-12-01T10:00:00Z', job: { id: 'j2' } } }], error: null }
    }
    const got = await readSiteChangeOrders(['b1'], ['j1', 'j2'])
    expect(got.error).toBeNull()
    expect(got.rows).toEqual([
      { id: 'co1', bid_id: 'b1', job_ledger_id: 'j1', created_by: 'u1', marker_job_id: null },
      { id: 'co2', bid_id: null, job_ledger_id: null, created_by: null, marker_job_id: 'j2' },
    ])
  })

  it('reads a large site in slices of a hundred', async () => {
    await readSiteChangeOrders(ids('b', 150), [])
    expect(state.calls.map((c) => (step(c, 'in')[0] as [string, string[]])[1].length)).toEqual([100, 50])
  })

  it('hands back no row and the reason when a read fails, and never throws', async () => {
    state.answer = () => ({ data: null, error: { message: 'permission denied for table estimates', code: '42501' } })
    const got = await readSiteChangeOrders(['b1'], [])
    expect(got.rows).toEqual([])
    expect(got.error).toBe("You don't have access to this change order list.")
  })
})
