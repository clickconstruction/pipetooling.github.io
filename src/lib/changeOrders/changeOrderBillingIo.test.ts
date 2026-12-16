import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ChangeOrderLineRow } from './changeOrderBilling'
import { jobChangeOrders } from './jobChangeOrders'
import { loadBidChangeOrders } from '../bidDocuments/changeOrderContractIo'
import { loadJobChangeOrders } from './jobChangeOrdersIo'
import { changeOrderIdsOnJob, linesOnJobFromRows, loadChangeOrderBilling } from './changeOrderBillingIo'

// Exercise the actual Supabase query builder and response parsing against a capped, offline table.
const request = vi.hoisted(() => vi.fn<typeof fetch>())
vi.mock('../supabase', async () => {
  const { createClient } = await import('@supabase/supabase-js')
  return {
    supabase: createClient('https://example.invalid', 'fixture', {
      global: { fetch: request },
      auth: { persistSession: false, autoRefreshToken: false },
    }),
  }
})

const job = { id: 'job', bidId: 'bid' }
const estimate = (id: string, total_cents: number) => ({
  id, total_cents, created_by: null, created_at: '2026-10-02T15:30:00Z', status: 'customer_accepted',
  bid_id: job.bidId, contract_job_id: job.id, job_ledger_id: job.id, doc_kind: 'change_order', estimate_number: 42,
})

function line(i: number, source = 'a', status: string | null = 'paid', bill = 1): ChangeOrderLineRow {
  const invoice = status ? { id: 'bill-' + bill, sequence_order: bill - 1, status } : null
  return { id: 'line-' + String(i).padStart(5, '0'), source_estimate_id: source, invoice_id: invoice?.id ?? null, jobs_ledger_invoices: invoice }
}

const lines = (n: number, source = 'a') => Array.from({ length: n }, (_, i) => line(i, source))
const queries: URL[] = []
let fixtures: ChangeOrderLineRow[]
let estimates: ReturnType<typeof estimate>[]
let cap: number
const refusal = () => new Response(JSON.stringify({ code: '42501', message: 'permission denied' }), { status: 403 })

beforeEach(() => {
  cap = 1000
  queries.length = 0
  fixtures = []
  estimates = []
  request.mockReset().mockImplementation(async (input) => {
    const url = new URL(String(input))
    queries.push(url)
    const q = url.searchParams
    const ids = q.get('source_estimate_id')?.slice(4, -1).split(',')
    const rows = url.pathname.endsWith('/estimates') ? [...estimates] : fixtures.filter((row) => ids?.includes(row.source_estimate_id ?? ''))
    if (q.get('order')?.endsWith('id.asc')) rows.sort((a, b) => a.id.localeCompare(b.id))
    const from = Number(q.get('offset') ?? 0)
    const page = rows.slice(from, from + Math.min(cap, Number(q.get('limit') ?? cap)))
    const range = page.length ? from + '-' + (from + page.length - 1) : '*'
    return new Response(JSON.stringify(page), { headers: { 'Content-Range': range + '/' + rows.length } })
  })
})

describe('loadChangeOrderBilling', () => {
  it('reads nothing when no change order is on a job', async () => {
    expect(await loadChangeOrderBilling([])).toEqual({})
    expect(request).not.toHaveBeenCalled()
  })

  it('reads each id once with its bills and leaves absent orders unknown', async () => {
    fixtures = [line(1, 'a', 'billed', 2), line(2, 'a', null), line(3, 'other')]
    const billing = await loadChangeOrderBilling(['a', 'a', 'b', ''])
    expect(queries[0]?.pathname).toBe('/rest/v1/jobs_ledger_fixtures')
    expect(queries[0]?.searchParams.get('source_estimate_id')).toBe('in.(a,b)')
    expect(queries[0]?.searchParams.get('select')).toContain('jobs_ledger_invoices!jobs_ledger_fixtures_invoice_id_fkey(id,sequence_order,status)')
    expect(billing).toEqual({ a: expect.objectContaining({ kind: 'part', lineCount: 2, openLineIds: [line(2).id] }) })
  })

  it.each([999, 1000, 1001, 2000])('keeps the last open line out of %i, even after a full page of paid lines', async (n) => {
    fixtures = [...lines(n - 1), line(n - 1, 'a', null)]
    const billing = await loadChangeOrderBilling(['a'])
    expect(billing?.a).toMatchObject({ kind: 'part', lineCount: n, openLineIds: [line(n - 1).id] })
    expect(queries).toHaveLength(Math.ceil(n / 1000))
  })

  it('reconciles the job when two orders share pages, including one with a later draft', async () => {
    cap = 317
    estimates = [estimate('a', 624075), estimate('b', 128099), estimate('c', 50000)]
    fixtures = [...lines(1000), line(1000, 'b'), line(1001, 'a', null), line(1002, 'b', 'ready_to_bill', 2), line(1003, 'c')].reverse()
    const billing = await loadChangeOrderBilling(['a', 'b', 'c'])
    expect(queries.map((q) => q.searchParams.get('offset'))).toEqual(['0', '317', '634', '951'])
    expect(queries.every((q) => q.searchParams.get('order') === 'id.asc')).toBe(true)
    expect(billing?.a).toMatchObject({ kind: 'part', lineCount: 1001, openLineIds: [line(1001).id], bills: [{ id: 'bill-1' }] })
    expect(billing?.b).toMatchObject({ kind: 'draft', lineCount: 2, bills: [{ id: 'bill-1' }, { id: 'bill-2' }] })
    expect(billing?.c).toMatchObject({ kind: 'billed', paid: true })
    const result = jobChangeOrders({ job, rows: await loadJobChangeOrders(job), jobTotalCents: 2802174, billing })
    expect(result.list.lines.find((r) => r.row?.id === 'a')?.press?.kind).toBe('bill_it')
    expect(result.money).toMatchObject({
      contractCents: 2000000, onJobCents: 802174, onJobCount: 3, nowCents: 2802174,
      notBilledCents: 752174, notBilledCount: 2, partBilledCount: 1,
    })
  })

  it('splits large id lists without dropping or duplicating lines across batches', async () => {
    const ids = Array.from({ length: 1001 }, (_, i) => 'co-' + i)
    fixtures = ids.map((id, i) => line(i, id, null))
    const billing = await loadChangeOrderBilling([...ids, ids[0]!])
    expect(Object.keys(billing ?? {})).toHaveLength(ids.length)
    expect(queries.every((url) => url.searchParams.get('source_estimate_id')!.split(',').length <= 150)).toBe(true)
    expect(billing?.['co-1000']).toEqual({ kind: 'open', lineCount: 1, openLineIds: [line(1000).id] })
  })

  it('returns null on refusal and discards earlier pages when a later page fails', async () => {
    request.mockResolvedValueOnce(refusal())
    expect(await loadChangeOrderBilling(['a'])).toBeNull()
    fixtures = [...lines(1000), line(1000, 'a', null)]
    const normal = request.getMockImplementation()!
    request.mockImplementationOnce(normal).mockResolvedValueOnce(refusal())
    expect(await loadChangeOrderBilling(['a'])).toBeNull()
  })

  it('retries a lost page without losing or repeating the first page, and gives up on a persistent failure', async () => {
    vi.useFakeTimers()
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      fixtures = [...lines(1000), line(1000, 'a', null)]
      request.mockImplementationOnce(request.getMockImplementation()!).mockRejectedValueOnce(new Error('Failed to fetch'))
      const retry = loadChangeOrderBilling(['a'])
      await vi.runAllTimersAsync()
      expect((await retry)?.a).toMatchObject({ kind: 'part', lineCount: 1001 })
      expect(queries.map((q) => q.searchParams.get('offset'))).toEqual(['0', '1000'])
      request.mockRejectedValue(new Error('Failed to fetch'))
      const offline = loadChangeOrderBilling(['a'])
      await vi.runAllTimersAsync()
      expect(await offline).toBeNull()
    } finally {
      warn.mockRestore()
      vi.useRealTimers()
    }
  })

  it('rejects missing counts and totals that change between pages', async () => {
    request.mockResolvedValueOnce(new Response('[]'))
    expect(await loadChangeOrderBilling(['a'])).toBeNull()
    cap = 1
    fixtures = lines(2)
    const normal = request.getMockImplementation()!
    request.mockImplementationOnce(normal).mockImplementationOnce((url, options) => {
      fixtures.push(line(2))
      return normal(url, options)
    })
    expect(await loadChangeOrderBilling(['a'])).toBeNull()
  })

  it('refuses an incomplete result if the server repeats a page or stops early', async () => {
    cap = 1
    fixtures = lines(2)
    const normal = request.getMockImplementation()!
    request.mockImplementationOnce(normal).mockImplementationOnce(() => normal(queries[queries.length - 1]!.href))
    expect(await loadChangeOrderBilling(['a'])).toBeNull()
    request.mockImplementationOnce(normal).mockResolvedValueOnce(new Response('[]', { headers: { 'Content-Range': '*/2' } }))
    expect(await loadChangeOrderBilling(['a'])).toBeNull()
  })
})

describe('the parent change orders', () => {
  it('reads past 1000 and keeps each order once when the job and bid both name it', async () => {
    estimates = Array.from({ length: 1001 }, (_, i) => estimate('co-' + i, 10000)).reverse()
    const byBid = await loadBidChangeOrders(job.bidId)
    const byJob = await loadJobChangeOrders(job)
    expect(byBid).toHaveLength(1001)
    expect(byJob.map((r) => r.id)).toEqual(byBid.map((r) => r.id))
    expect(queries.every((q) => q.searchParams.get('order') === 'created_at.asc,id.asc' && q.searchParams.get('doc_kind') === 'eq.change_order')).toBe(true)
    expect(queries.filter((q) => q.searchParams.get('contract_job_id') === 'eq.job')).toHaveLength(2)
    expect(queries.filter((q) => q.searchParams.get('bid_id') === 'eq.bid')).toHaveLength(4)
  })

  it('does not return a shortened list after a later refusal', async () => {
    estimates = [estimate('a', 200), estimate('b', 300)]
    cap = 1
    request.mockImplementationOnce(request.getMockImplementation()!).mockResolvedValueOnce(refusal())
    await expect(loadBidChangeOrders(job.bidId)).rejects.toThrow()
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
