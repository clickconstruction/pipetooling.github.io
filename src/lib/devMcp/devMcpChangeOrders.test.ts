import { describe, expect, it } from 'vitest'
import { bidChangeOrders, CHANGE_ORDER_SELECT, CHANGE_ORDERS_MAX, changeOrderBillingFromRows, changeOrderLinesRead, JOB_CHANGE_ORDER_SELECT, jobChangeOrderReads, jobChangeOrdersOut } from '../../../supabase/functions/_shared/devMcpChangeOrders'
import { getBid, getJob, type Row } from '../../../supabase/functions/_shared/devMcpComposites'
import { jobChangeOrders, type JobChangeOrderReadRow } from '../changeOrders/jobChangeOrders'
import { bidShortReply } from '../../../supabase/functions/_shared/devMcpShortFirst'
import { contractChangeOrders, type ContractChangeOrderRow } from '../changeOrders/contractChangeOrders'
import { CHANGE_ORDER_LINE_COLUMNS, type ChangeOrderBilling } from '../changeOrders/changeOrderBilling'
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
    const got = bidChangeOrders({ agreed_value: 10000, bid_value: 9000 }, ROWS, undefined, NOW)
    const kernel = contractChangeOrders({ bid: { agreed_value: 10000, bid_value: 9000 }, rows: ROWS as unknown as ContractChangeOrderRow[], now: NOW })
    expect(got.count).toBe(3)
    expect(got.contract).toEqual({ original: 10000, signed: 1200, signed_count: 1, now: 11200, waiting_on_the_customer: 450.5, waiting_count: 1 })
    expect((got.contract as Row).now).toBe((kernel.sum.nowCents as number) / 100)
  })

  it('lists each change order in the list’s own group, with its number on the contract and no value mark', () => {
    const got = bidChangeOrders({ agreed_value: 10000 }, ROWS, undefined, NOW)
    const groups = got.groups as Array<{ group: string; lines: Row[] }>
    expect(groups.map((g) => g.group)).toEqual(['Needs you', 'Waiting on the customer', 'Done'])
    expect(groups[0]!.lines[0]).toMatchObject({ number: 3, estimate_number: 317, state: 'draft', net: null, page: '/estimates/317' })
    expect(groups[1]!.lines[0]).toMatchObject({ number: 2, estimate_number: 316, state: 'sent', net: 450.5 })
    expect(groups[2]!.lines[0]).toMatchObject({ number: 1, estimate_number: 315, state: 'on_job', net: 1200, on_job: 'job-1', what: 'Move the cleanout' })
    for (const g of groups) for (const l of g.lines) expect(String(l.stands)).not.toMatch(/[{}\u0001-\u001f]/)
    expect(String(groups[2]!.lines[0]!.stands)).toMatch(/^On the job/)
  })

  it('answers a bid with no change order as none, and says so when the read is full', () => {
    expect(bidChangeOrders({}, [], undefined, NOW)).toMatchObject({ count: 0, groups: [], contract: { original: null, now: null, signed: 0 } })
    expect(bidChangeOrders({}, [], undefined, NOW)).not.toHaveProperty('note')
    const full = Array.from({ length: CHANGE_ORDERS_MAX }, (_, i) => order({ id: `co-${i}`, estimate_number: 1000 + i }))
    expect(String(bidChangeOrders({}, full, undefined, NOW).note)).toContain(`stops at ${CHANGE_ORDERS_MAX} rows`)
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
  { ...ROWS[0]!, job_ledger_id: JOB, contract_job_id: JOB },
  { ...ROWS[1]!, contract_job_id: null },
  { ...ROWS[2]!, contract_job_id: null },
  { ...order({ id: 'co-4', estimate_number: 318, status: 'customer_accepted', total_cents: 99900, created_at: '2026-12-06T16:00:00Z', job_ledger_id: OTHER_JOB }), contract_job_id: OTHER_JOB },
  { ...order({ id: 'co-5', estimate_number: 319, status: 'sent', total_cents: 20000, created_at: '2026-12-07T15:00:00Z', sent_at: '2026-12-07T16:00:00Z', bid_id: undefined }), bid_id: null, contract_job_id: JOB },
  { ...order({ id: 'co-6', estimate_number: 320, status: 'sent', total_cents: 77700, created_at: '2026-12-07T17:00:00Z', sent_at: '2026-12-07T18:00:00Z' }), contract_job_id: OTHER_JOB },
]
const JOB_ROW = { id: JOB, bid_id: BID, revenue: 11200 }

describe('jobChangeOrdersOut', () => {
  it('answers the job’s money line in dollars, as the Bill tab adds it up, and keeps another job’s rows out', () => {
    const got = jobChangeOrdersOut(JOB_ROW, [...JOB_ROWS, ...JOB_ROWS], undefined, NOW)
    expect(got.count).toBe(4)
    expect(got.money).toMatchObject({ contract: 10000, change_orders_on_the_job: 1200, on_the_job_count: 1, now: 11200, signed_not_on_the_job: 0, signed_count: 0, waiting_on_the_customer: 650.5, waiting_count: 2 })
    const lines = (got.groups as Array<{ lines: Array<{ id: string; number: number }> }>).flatMap((g) => g.lines)
    expect(lines.map((l) => l.id).sort()).toEqual(['co-1', 'co-2', 'co-3', 'co-5'])
    // Each keeps the number it has on its contract: the screen's kernel over the same rows says the same.
    const screen = jobChangeOrders({ job: { id: JOB, bidId: BID }, rows: JOB_ROWS as unknown as JobChangeOrderReadRow[], jobTotalCents: 1120000, now: NOW })
    expect(lines.map((l) => [l.id, l.number]).sort()).toEqual(screen.list.lines.map((l) => [l.row!.id, l.number]).sort())
  })

  it('says nothing of a total the job does not hold, and reads by the typed column and the bid', () => {
    expect(jobChangeOrdersOut({ id: JOB, bid_id: null, revenue: null }, [], undefined, NOW).money).toMatchObject({ contract: null, now: null })
    expect(jobChangeOrderReads(JOB, BID).map((r) => r.column)).toEqual(['contract_job_id', 'bid_id'])
    expect(jobChangeOrderReads(JOB, null).map((r) => r.column)).toEqual(['contract_job_id'])
    // No embed of a job: `estimates` names `jobs_ledger` by two keys, so an embed must name its key.
    expect(JOB_CHANGE_ORDER_SELECT).not.toMatch(/[(!]/)
    // The wizard's marker is no longer read: the typed column holds the job it named.
    expect(JOB_CHANGE_ORDER_SELECT).not.toContain('field_write_up')
  })
})

describe('get_job', () => {
  it('reads the job’s change orders with columns the door accepts, and answers them beside the job’s money', async () => {
    const reader = catalogReader({ rows: { jobs_ledger: [{ ...JOB_ROW, click_number: '2901', materials: [], invoices: [], payments: [], team: [] }], estimates: JOB_ROWS } })
    const job = (await getJob(reader, JOB, '2026-12-08')) as Record<string, unknown>
    // Two reads: the rows the typed column gives to the job, and the rows on its bid.
    expect(reader.asked.filter((a) => a === 'rows:estimates')).toHaveLength(2)
    expect(noErrors(job.change_orders)).toEqual([])
    expect(job.change_orders).toMatchObject({ count: 4, money: { contract: 10000, now: 11200 } })
  })
})

/**
 * Finding 1080: the seat answered a change order on a job under Done while the job's Bill tab drew it under Needs
 * you, because the tab hands the kernel where each one stands with its bills and the seat did not. Both now make the
 * same read and hand the kernel the same thing. ZZ Test rows alone.
 */
const SIGNED_ON_JOB: Row[] = [
  { ...order({ id: 'co-7', estimate_number: 401, status: 'customer_accepted', total_cents: 60000, job_ledger_id: JOB, acceptor_consented_at: '2026-12-09T15:00:00Z' }), contract_job_id: JOB },
  { ...order({ id: 'co-8', estimate_number: 402, status: 'customer_accepted', total_cents: 40000, created_at: '2026-12-02T15:00:00Z', job_ledger_id: JOB, acceptor_consented_at: '2026-12-09T16:00:00Z' }), contract_job_id: JOB },
  { ...order({ id: 'co-9', estimate_number: 403, status: 'customer_accepted', total_cents: 5000, created_at: '2026-12-03T15:00:00Z', job_ledger_id: OTHER_JOB, acceptor_consented_at: '2026-12-09T17:00:00Z' }), contract_job_id: OTHER_JOB },
]
const line = (id: string, estimateId: string, bill: { id: string; sequence_order: number; status: string } | null): Row => ({ id, source_estimate_id: estimateId, invoice_id: bill?.id ?? null, jobs_ledger_invoices: bill })
const ON_NO_BILL: Row[] = [line('l1', 'co-7', null), line('l2', 'co-8', null)]
const groupsOf = (out: Row) => (out.groups as Array<{ group: string; lines: Row[] }>).map((g) => [g.group, g.lines.map((l) => l.id)])

describe('where a change order on a job stands with its bills (finding 1080)', () => {
  it('asks for the lines the screens ask for: the kernel’s columns, and on a job the change orders on that job alone', () => {
    expect(changeOrderLinesRead(SIGNED_ON_JOB)).toEqual({ table: 'jobs_ledger_fixtures', select: CHANGE_ORDER_LINE_COLUMNS, column: 'source_estimate_id', ids: ['co-7', 'co-8', 'co-9'] })
    expect(changeOrderLinesRead([...SIGNED_ON_JOB, ...SIGNED_ON_JOB], JOB).ids).toEqual(['co-7', 'co-8'])
    // A draft, a sent one and a signed one on no job have no line to read.
    expect(changeOrderLinesRead(ROWS.slice(1)).ids).toEqual([])
  })

  it('answers two change orders on the job and on no bill under Needs you, in the Bill tab’s words', () => {
    const billing = changeOrderBillingFromRows(ON_NO_BILL)
    const got = jobChangeOrdersOut({ id: JOB, bid_id: BID, revenue: 2000 }, SIGNED_ON_JOB, billing, NOW)
    const groups = got.groups as Array<{ group: string; lines: Row[] }>
    expect(groups.map((g) => g.group)).toEqual(['Needs you'])
    expect(groups[0]!.lines.map((l) => l.stands)).toEqual(['On the job · signed Dec 9 · not billed yet', 'On the job · signed Dec 9 · not billed yet'])
    expect(groups[0]!.lines.map((l) => l.billing)).toEqual(['open', 'open'])
    expect(got.money).toMatchObject({ contract: 1000, change_orders_on_the_job: 1000, on_the_job_count: 2, on_the_job_not_billed: 1000, not_billed_count: 2, part_billed_count: 0, now: 2000 })
    expect(got).not.toHaveProperty('bills')
  })

  it('puts every line in the group the screen’s kernel puts it in, whatever its bills', () => {
    const standings: Array<Record<string, ChangeOrderBilling>> = [
      changeOrderBillingFromRows(ON_NO_BILL),
      changeOrderBillingFromRows([line('l1', 'co-7', { id: 'b1', sequence_order: 0, status: 'billed' }), line('l2', 'co-8', { id: 'b2', sequence_order: 1, status: 'ready_to_bill' })]),
      changeOrderBillingFromRows([line('l1', 'co-7', { id: 'b1', sequence_order: 0, status: 'paid' }), line('l2', 'co-8', null), line('l3', 'co-8', { id: 'b1', sequence_order: 0, status: 'paid' })]),
      {},
    ]
    for (const billing of standings) {
      const seat = jobChangeOrdersOut({ id: JOB, bid_id: BID, revenue: 2000 }, SIGNED_ON_JOB, billing, NOW)
      const screen = jobChangeOrders({ job: { id: JOB, bidId: BID }, rows: SIGNED_ON_JOB as unknown as JobChangeOrderReadRow[], jobTotalCents: 200000, billing, now: NOW })
      expect(groupsOf(seat)).toEqual(screen.list.groups.map((g) => [g.label, g.lines.map((l) => l.row!.id)]))
      const bidSeat = bidChangeOrders({ agreed_value: 1000 }, SIGNED_ON_JOB, billing, NOW)
      const bidScreen = contractChangeOrders({ bid: { agreed_value: 1000 }, rows: SIGNED_ON_JOB as unknown as ContractChangeOrderRow[], billing, now: NOW })
      expect(groupsOf(bidSeat)).toEqual(bidScreen.groups.map((g) => [g.label, g.lines.map((l) => l.row!.id)]))
    }
    // A billed one is done, and one on a draft nobody sent still needs a person.
    const mixed = jobChangeOrdersOut({ id: JOB, bid_id: BID, revenue: 2000 }, SIGNED_ON_JOB, standings[1], NOW)
    expect(groupsOf(mixed)).toEqual([['Needs you', ['co-8']], ['Done', ['co-7']]])
  })

  it('says so when the lines could not be read, and claims nothing about a bill', () => {
    const got = jobChangeOrdersOut({ id: JOB, bid_id: BID, revenue: 2000 }, SIGNED_ON_JOB, null, NOW)
    expect(groupsOf(got)).toEqual([['Done', ['co-7', 'co-8']]])
    expect(String(got.bills)).toContain('could not be read')
    expect(String(bidChangeOrders({}, SIGNED_ON_JOB, null, NOW).bills)).toContain('could not be read')
    for (const l of (got.groups as Array<{ lines: Row[] }>)[0]!.lines) expect(l).not.toHaveProperty('billing')
  })

  it('get_job and get_bid read the lines through the door and answer by them', async () => {
    const rows = { jobs_ledger: [{ id: JOB, bid_id: BID, revenue: 2000, click_number: '2901', materials: [], invoices: [], payments: [], team: [] }], bids: [{ id: BID, bid_number: '648', project_name: 'ZZ Test bid', agreed_value: 1000 }], service_types: [], estimates: SIGNED_ON_JOB, jobs_ledger_fixtures: ON_NO_BILL }
    const reader = catalogReader({ rows })
    const job = (await getJob(reader, JOB, '2026-12-08')) as Record<string, unknown>
    expect(reader.asked).toContain('rows:jobs_ledger_fixtures')
    expect(noErrors(job.change_orders)).toEqual([])
    expect(groupsOf(job.change_orders as Row)).toEqual([['Needs you', ['co-7', 'co-8']]])
    const bid = (await getBid(catalogReader({ rows }), BID)) as Record<string, unknown>
    expect(groupsOf(bid.change_orders as Row)).toEqual([['Needs you', ['co-7', 'co-8']], ['Done', ['co-9']]])
  })

  it('get_job keeps its change orders when the lines’ read fails', async () => {
    const inner = catalogReader({ rows: { jobs_ledger: [{ id: JOB, bid_id: BID, revenue: 2000, click_number: '2901', materials: [], invoices: [], payments: [], team: [] }], estimates: SIGNED_ON_JOB } })
    const reader = { ...inner, rows: async (table: string, query: Parameters<typeof inner.rows>[1]) => {
      if (table === 'jobs_ledger_fixtures') throw new Error('Failed to fetch')
      return inner.rows(table, query)
    } }
    const job = (await getJob(reader, JOB, '2026-12-08')) as Record<string, unknown>
    expect(groupsOf(job.change_orders as Row)).toEqual([['Done', ['co-7', 'co-8']]])
    expect(String((job.change_orders as Row).bills)).toContain('could not be read')
  })
})
