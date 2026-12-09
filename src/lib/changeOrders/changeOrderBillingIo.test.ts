import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({ result: { data: [] as unknown[], error: null as unknown }, calls: [] as Array<{ table: string; columns: string; column: string; ids: string[] }>, throws: false }))

vi.mock('../supabase', () => ({
  supabase: {
    from: (table: string) => ({
      select: (columns: string) => ({
        in: (column: string, ids: string[]) => ({
          limit: async () => {
            h.calls.push({ table, columns, column, ids })
            if (h.throws) throw new Error('Failed to fetch')
            return h.result
          },
        }),
      }),
    }),
  },
}))

import { changeOrderIdsOnJob, linesOnJobFromRows, loadChangeOrderBilling } from './changeOrderBillingIo'

describe('loadChangeOrderBilling', () => {
  beforeEach(() => {
    h.calls.length = 0
    h.result = { data: [], error: null }
    h.throws = false
  })

  it('reads nothing when no change order is on a job', async () => {
    expect(await loadChangeOrderBilling([])).toEqual({})
    expect(h.calls).toHaveLength(0)
  })

  it('reads the lines that remember the change orders, each id once, with their bills', async () => {
    h.result = {
      data: [
        { id: 'l1', source_estimate_id: 'co-1', invoice_id: 'b2', jobs_ledger_invoices: { id: 'b2', sequence_order: 1, status: 'billed' } },
        { id: 'l2', source_estimate_id: 'co-1', invoice_id: null, jobs_ledger_invoices: null },
      ],
      error: null,
    }
    const billing = await loadChangeOrderBilling(['co-1', 'co-1', 'co-2'])
    expect(h.calls[0]).toMatchObject({ table: 'jobs_ledger_fixtures', column: 'source_estimate_id', ids: ['co-1', 'co-2'] })
    expect(h.calls[0]?.columns).toContain('jobs_ledger_invoices!jobs_ledger_fixtures_invoice_id_fkey(id, sequence_order, status)')
    expect(billing?.['co-1']).toMatchObject({ kind: 'part', lineCount: 2, openLineIds: ['l2'] })
    expect(billing?.['co-2']).toBeUndefined()
  })

  it('answers null when the read is refused or the line drops, and never throws', async () => {
    h.result = { data: [], error: { message: 'column jobs_ledger_fixtures.source_estimate_id does not exist' } }
    expect(await loadChangeOrderBilling(['co-1'])).toBeNull()
    h.throws = true
    expect(await loadChangeOrderBilling(['co-1'])).toBeNull()
  })
})

describe('linesOnJobFromRows', () => {
  it('counts a line as on a bill when its bill could not be read, and skips a line with no source', () => {
    expect(
      linesOnJobFromRows([
        { id: 'l1', source_estimate_id: 'co-1', invoice_id: 'b9', jobs_ledger_invoices: null },
        { id: 'l2', source_estimate_id: null, invoice_id: null, jobs_ledger_invoices: null },
      ]),
    ).toEqual([{ id: 'l1', estimateId: 'co-1', bill: { id: 'b9', sequenceOrder: null, status: null } }])
  })
})

describe('changeOrderIdsOnJob', () => {
  it('keeps the signed rows that are on a job', () => {
    expect(
      changeOrderIdsOnJob([
        { id: 'a', status: 'customer_accepted', job_ledger_id: 'j' },
        { id: 'b', status: 'customer_accepted', job_ledger_id: null },
        { id: 'c', status: 'sent', job_ledger_id: null },
      ]),
    ).toEqual(['a'])
  })

  it('keeps one job’s alone when it is given the job, each id once', () => {
    const rows = [
      { id: 'a', status: 'customer_accepted', job_ledger_id: 'j' },
      { id: 'd', status: 'customer_accepted', job_ledger_id: 'other' },
      { id: 'a', status: 'customer_accepted', job_ledger_id: 'j' },
    ]
    expect(changeOrderIdsOnJob(rows, 'j')).toEqual(['a'])
    expect(changeOrderIdsOnJob(rows)).toEqual(['a', 'd'])
  })
})
