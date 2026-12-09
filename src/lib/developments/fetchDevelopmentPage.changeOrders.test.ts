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

import { changeOrderMarkerJobId, readSiteChangeOrderBilling, readSiteChangeOrders } from './fetchDevelopmentPage'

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

describe('readSiteChangeOrderBilling: where the site’s change orders stand with their bills (PR 8)', () => {
  const onJob = (id: string) => ({ id, status: 'customer_accepted', job_ledger_id: 'j1' })

  it('asks for nothing when no change order is on a job', async () => {
    expect(await readSiteChangeOrderBilling([{ id: 'c1', status: 'sent', job_ledger_id: null }, { id: 'c2', status: 'customer_accepted', job_ledger_id: null }])).toEqual({})
    expect(state.calls).toHaveLength(0)
  })

  it('reads the lines that remember a change order on a job, and says where each one stands', async () => {
    state.answer = () => ({
      data: [
        { id: 'l1', source_estimate_id: 'c1', invoice_id: null, jobs_ledger_invoices: null },
        { id: 'l2', source_estimate_id: 'c2', invoice_id: 'inv-2', jobs_ledger_invoices: { id: 'inv-2', sequence_order: 1, status: 'billed' } },
      ],
      error: null,
    })
    const billing = await readSiteChangeOrderBilling([onJob('c1'), onJob('c2'), onJob('c3'), { id: 'c4', status: 'draft', job_ledger_id: null }])
    expect(state.calls.map((c) => c.table)).toEqual(['jobs_ledger_fixtures'])
    expect(step(state.calls[0]!, 'in')).toEqual([['source_estimate_id', ['c1', 'c2', 'c3']]])
    expect(billing?.c1).toEqual({ kind: 'open', lineCount: 1, openLineIds: ['l1'] })
    expect(billing?.c2?.kind).toBe('billed')
    // One with no line that remembers it is left out: the kernel reads it as unknown.
    expect(billing && 'c3' in billing).toBe(false)
  })

  it('asks in slices on a large site, and answers null when one slice fails: half an answer would mislead', async () => {
    const many = ids('c', 150).map(onJob)
    expect(await readSiteChangeOrderBilling(many)).toEqual({})
    expect(state.calls.length).toBeGreaterThan(1)
    const asked = state.calls.flatMap((c) => (step(c, 'in')[0]?.[1] ?? []) as string[])
    expect(asked).toHaveLength(150)
    state.calls = []
    let n = 0
    state.answer = () => (n++ === 0 ? { data: [], error: null } : { data: null, error: { message: 'permission denied', code: '42501' } })
    expect(await readSiteChangeOrderBilling(many)).toBeNull()
  })
})
