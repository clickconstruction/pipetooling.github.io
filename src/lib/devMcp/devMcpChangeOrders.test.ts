import { describe, expect, it } from 'vitest'
import { bidChangeOrders, CHANGE_ORDER_SELECT, CHANGE_ORDERS_MAX, JOB_CHANGE_ORDER_SELECT, jobChangeOrderReads, jobChangeOrdersOut } from '../../../supabase/functions/_shared/devMcpChangeOrders'
import { getBid, getJob, type Row } from '../../../supabase/functions/_shared/devMcpComposites'
import { jobChangeOrders, type JobChangeOrderReadRow } from '../changeOrders/jobChangeOrders'
import { bidShortReply } from '../../../supabase/functions/_shared/devMcpShortFirst'
import { contractChangeOrders, type ContractChangeOrderRow } from '../changeOrders/contractChangeOrders'
import { catalogReader, noErrors } from './catalogReader'

/**
 * A contract's change orders through the dev seat (punch list #491, PR 9): `get_bid` answers them through the list's
 * own kernel, so the seat's sum and states are the card's. ZZ Test rows alone.
 */
const BID = '22222222-2222-4222-8222-222222222222'
const NOW = new Date('2026-12-08T18:00:00Z')
const order = (over: Partial<ContractChangeOrderRow> & { bid_id?: string }): Row => ({
  id: 'co-1',
  estimate_number: 315,
  title: 'Change order for ZZ Test Customer',
  status: 'draft',
  total_cents: 120000,
  created_at: '2026-12-01T15:00:00Z',
  sent_at: null,
  acceptor_consented_at: null,
  acceptor_printed_name: null,
  customer_email: null,
  job_ledger_id: null,
  bid_id: BID,
  change_order_fields: { description_of_change: 'Move the cleanout' },
  customer_attachment_url: null,
  ...over,
})
const ROWS = [
  order({ id: 'co-1', estimate_number: 315, status: 'customer_accepted', total_cents: 120000, job_ledger_id: 'job-1', acceptor_consented_at: '2026-12-03T15:00:00Z' }),
  order({ id: 'co-2', estimate_number: 316, status: 'sent', total_cents: 45050, created_at: '2026-12-04T15:00:00Z', sent_at: '2026-12-05T15:00:00Z' }),
  order({ id: 'co-3', estimate_number: 317, status: 'draft', total_cents: null, created_at: '2026-12-06T15:00:00Z' }),
]

describe('bidChangeOrders', () => {
  it('answers the contract’s sum in dollars, as the card adds it up', () => {
    const got = bidChangeOrders({ agreed_value: 10000, bid_value: 9000 }, ROWS, NOW)
    const kernel = contractChangeOrders({ bid: { agreed_value: 10000, bid_value: 9000 }, rows: ROWS as unknown as ContractChangeOrderRow[], now: NOW })
    expect(got.count).toBe(3)
    expect(got.contract).toEqual({ original: 10000, signed: 1200, signed_count: 1, now: 11200, waiting_on_the_customer: 450.5, waiting_count: 1 })
    expect((got.contract as Row).now).toBe((kernel.sum.nowCents as number) / 100)
  })

  it('lists each change order in the list’s own group, with its number on the contract and no value mark', () => {
    const got = bidChangeOrders({ agreed_value: 10000 }, ROWS, NOW)
    const groups = got.groups as Array<{ group: string; lines: Row[] }>
    expect(groups.map((g) => g.group)).toEqual(['Needs you', 'Waiting on the customer', 'Done'])
    expect(groups[0]!.lines[0]).toMatchObject({ number: 3, estimate_number: 317, state: 'draft', net: null, page: '/estimates/317' })
    expect(groups[1]!.lines[0]).toMatchObject({ number: 2, estimate_number: 316, state: 'sent', net: 450.5 })
    expect(groups[2]!.lines[0]).toMatchObject({ number: 1, estimate_number: 315, state: 'on_job', net: 1200, on_job: 'job-1', what: 'Move the cleanout' })
    for (const g of groups) for (const l of g.lines) expect(String(l.stands)).not.toMatch(/[{}\u0001-\u001f]/)
    expect(String(groups[2]!.lines[0]!.stands)).toMatch(/^On the job/)
  })

  it('answers a bid with no change order as none, and says so when the read is full', () => {
    expect(bidChangeOrders({}, [], NOW)).toMatchObject({ count: 0, groups: [], contract: { original: null, now: null, signed: 0 } })
    expect(bidChangeOrders({}, [], NOW)).not.toHaveProperty('note')
    const full = Array.from({ length: CHANGE_ORDERS_MAX }, (_, i) => order({ id: `co-${i}`, estimate_number: 1000 + i }))
    expect(String(bidChangeOrders({}, full, NOW).note)).toContain(`stops at ${CHANGE_ORDERS_MAX} rows`)
  })
})

describe('get_bid', () => {
  it('reads the bid’s change orders with columns the door accepts, and answers them whole and short', async () => {
    const reader = catalogReader({ rows: { bids: [{ id: BID, bid_number: '648', project_name: 'ZZ Test bid', agreed_value: 10000 }], service_types: [], estimates: ROWS } })
    const bid = (await getBid(reader, BID)) as Record<string, unknown>
    expect(reader.asked).toContain('rows:estimates')
    expect(bid.change_orders).toMatchObject({ count: 3, contract: { now: 11200 } })
    expect(bidShortReply(bid, []).change_orders).toEqual(bid.change_orders)
    expect(CHANGE_ORDER_SELECT).not.toMatch(/line_items_snapshot|created_by/)
  })
})

const JOB = '33333333-3333-4333-8333-333333333333'
const OTHER_JOB = '44444444-4444-4444-8444-444444444444'
/** The bid's three rows with the first on this job, one on another job, and two the typed column alone gives to a job. */
const JOB_ROWS: Row[] = [
  { ...ROWS[0]!, job_ledger_id: JOB, contract_job_id: JOB, field_write_up: null },
  { ...ROWS[1]!, contract_job_id: null, field_write_up: null },
  { ...ROWS[2]!, contract_job_id: null, field_write_up: null },
  { ...order({ id: 'co-4', estimate_number: 318, status: 'customer_accepted', total_cents: 99900, created_at: '2026-12-06T16:00:00Z', job_ledger_id: OTHER_JOB }), contract_job_id: OTHER_JOB, field_write_up: null },
  { ...order({ id: 'co-5', estimate_number: 319, status: 'sent', total_cents: 20000, created_at: '2026-12-07T15:00:00Z', sent_at: '2026-12-07T16:00:00Z', bid_id: undefined }), bid_id: null, contract_job_id: JOB, field_write_up: null },
  { ...order({ id: 'co-6', estimate_number: 320, status: 'sent', total_cents: 77700, created_at: '2026-12-07T17:00:00Z', sent_at: '2026-12-07T18:00:00Z' }), contract_job_id: OTHER_JOB, field_write_up: null },
]
const JOB_ROW = { id: JOB, bid_id: BID, revenue: 11200 }

describe('jobChangeOrdersOut', () => {
  it('answers the job’s money line in dollars, as the Bill tab adds it up, and keeps another job’s rows out', () => {
    const got = jobChangeOrdersOut(JOB_ROW, [...JOB_ROWS, ...JOB_ROWS], NOW)
    expect(got.count).toBe(4)
    expect(got.money).toMatchObject({ contract: 10000, change_orders_on_the_job: 1200, on_the_job_count: 1, now: 11200, signed_not_on_the_job: 0, signed_count: 0, waiting_on_the_customer: 650.5, waiting_count: 2 })
    const lines = (got.groups as Array<{ lines: Array<{ id: string; number: number }> }>).flatMap((g) => g.lines)
    expect(lines.map((l) => l.id).sort()).toEqual(['co-1', 'co-2', 'co-3', 'co-5'])
    // Each keeps the number it has on its contract: the screen's kernel over the same rows says the same.
    const marked = JOB_ROWS.map((r) => (r.id === 'co-5' || r.id === 'co-6' ? { ...r, field_write_up: { job: { id: r.contract_job_id } } } : r)) as unknown as JobChangeOrderReadRow[]
    const screen = jobChangeOrders({ job: { id: JOB, bidId: BID }, rows: marked, jobTotalCents: 1120000, now: NOW })
    expect(lines.map((l) => [l.id, l.number]).sort()).toEqual(screen.list.lines.map((l) => [l.row!.id, l.number]).sort())
  })

  it('says nothing of a total the job does not hold, and reads by the job, the typed column and the bid', () => {
    expect(jobChangeOrdersOut({ id: JOB, bid_id: null, revenue: null }, [], NOW).money).toMatchObject({ contract: null, now: null })
    expect(jobChangeOrderReads(JOB, BID).map((r) => r.column)).toEqual(['job_ledger_id', 'contract_job_id', 'bid_id'])
    expect(jobChangeOrderReads(JOB, null).map((r) => r.column)).toEqual(['job_ledger_id', 'contract_job_id'])
    // No embed of a job: `estimates` names `jobs_ledger` by two keys, so an embed must name its key.
    expect(JOB_CHANGE_ORDER_SELECT).not.toMatch(/[(!]/)
  })
})

describe('get_job', () => {
  it('reads the job’s change orders with columns the door accepts, and answers them beside the job’s money', async () => {
    const reader = catalogReader({ rows: { jobs_ledger: [{ ...JOB_ROW, click_number: '2901', materials: [], invoices: [], payments: [], team: [] }], estimates: JOB_ROWS } })
    const job = (await getJob(reader, JOB, '2026-12-08')) as Record<string, unknown>
    expect(reader.asked.filter((a) => a === 'rows:estimates')).toHaveLength(3)
    expect(noErrors(job.change_orders)).toEqual([])
    expect(job.change_orders).toMatchObject({ count: 4, money: { contract: 10000, now: 11200 } })
  })
})
