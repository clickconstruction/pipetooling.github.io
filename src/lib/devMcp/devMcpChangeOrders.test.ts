import { describe, expect, it } from 'vitest'
import { bidChangeOrders, CHANGE_ORDER_SELECT, CHANGE_ORDERS_MAX } from '../../../supabase/functions/_shared/devMcpChangeOrders'
import { getBid, type Row } from '../../../supabase/functions/_shared/devMcpComposites'
import { bidShortReply } from '../../../supabase/functions/_shared/devMcpShortFirst'
import { contractChangeOrders, type ContractChangeOrderRow } from '../changeOrders/contractChangeOrders'
import { catalogReader } from './catalogReader'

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
