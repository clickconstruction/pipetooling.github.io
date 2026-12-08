// A contract's change orders through the dev seat (punch list #491, PR 9): `get_bid` and `get_job` answer them
// through the list's own kernel (`lib/changeOrders/contractChangeOrders.ts`, bundled from the kernel copy), so
// where a change order stands on the seat is where it stands on Bids → Change Order. A change order is an
// `estimates` row of kind `change_order`. Nothing here reads the network.

import { contractChangeOrders, type ContractChangeOrderLine, type ContractChangeOrderRow } from './gcKernels/lib/changeOrders/contractChangeOrders.ts'
import { plainSentence } from './gcKernels/lib/valuesInPlace.ts'

type Row = Record<string, unknown>

/** The columns the list reads, as `loadBidChangeOrders` reads them, less the writer and the lines. */
export const CHANGE_ORDER_SELECT =
  'id,estimate_number,title,status,total_cents,created_at,sent_at,acceptor_consented_at,acceptor_printed_name,customer_email,job_ledger_id,bid_id,change_order_fields,customer_attachment_url'
/** The most change orders one read takes: the door's own page. A contract past it says so. */
export const CHANGE_ORDERS_MAX = 200

const dollars = (cents: number | null): number | null => (cents === null ? null : cents / 100)

/** One line as the seat answers it: the list's own number, words and state, with the money in dollars. */
function lineOut(l: ContractChangeOrderLine): Row {
  return {
    number: l.number,
    estimate_number: l.row?.estimate_number ?? null,
    id: l.row?.id ?? null,
    what: l.what,
    state: l.state,
    stands: [l.stateWord, plainSentence(l.detail)].filter(Boolean).join(' · '),
    net: dollars(l.netCents),
    days: l.days,
    on_job: l.row?.job_ledger_id ?? null,
    page: l.row ? `/estimates/${l.row.estimate_number}` : null,
  }
}

/**
 * A bid's change orders: the contract's sum as the card draws it and every line in its group, what needs a
 * person first. `rows` are the bid's `estimates` rows of kind `change_order`.
 */
export function bidChangeOrders(bid: Row, rows: readonly Row[], now?: Date): Row {
  const list = contractChangeOrders({
    bid: { agreed_value: bid.agreed_value as number | string | null | undefined, bid_value: bid.bid_value as number | string | null | undefined },
    rows: rows as unknown as ContractChangeOrderRow[],
    now,
  })
  return {
    source: 'contractChangeOrders — the list on Bids → Change Order',
    count: list.savedCount,
    contract: {
      original: dollars(list.sum.originalCents),
      signed: dollars(list.sum.signedCents),
      signed_count: list.sum.signedCount,
      now: dollars(list.sum.nowCents),
      waiting_on_the_customer: dollars(list.sum.waitingCents),
      waiting_count: list.sum.waitingCount,
    },
    groups: list.groups.map((g) => ({ group: g.label, lines: g.lines.map(lineOut) })),
    ...(rows.length >= CHANGE_ORDERS_MAX ? { note: `the read stops at ${CHANGE_ORDERS_MAX} rows, so there may be more: read_rows on estimates, bid_id eq and doc_kind eq change_order, reads on` } : {}),
  }
}
