// A contract's change orders through the dev seat (punch list #491, PR 9): `get_bid` and `get_job` answer them
// through the list's own kernels (`lib/changeOrders/contractChangeOrders.ts` and the job window's
// `jobChangeOrders.ts`, bundled from the kernel copy), so where a change order stands on the seat is where it
// stands on Bids → Change Order and on the job window's Bill tab. A change order is an
// `estimates` row of kind `change_order`. Nothing here reads the network.
//
// Since 0.144.0 (finding 1080) both answers take `billing`, where each change order on a job stands with its bills,
// as the two screens do: a change order on a job with a line on no bill reads under Needs you here as it does there.
// What the read of the lines asks for and what its rows mean are the kernel's (`changeOrderBilling.ts`).

import { contractChangeOrders, type ContractChangeOrderLine, type ContractChangeOrderRow } from './gcKernels/lib/changeOrders/contractChangeOrders.ts'
import { jobChangeOrders, type JobChangeOrderReadRow } from './gcKernels/lib/changeOrders/jobChangeOrders.ts'
import { billingFromLineRows, CHANGE_ORDER_LINE_COLUMNS, CHANGE_ORDER_LINE_KEY, CHANGE_ORDER_LINE_TABLE, changeOrderIdsOnJob, type ChangeOrderBilling, type ChangeOrderLineRow } from './gcKernels/lib/changeOrders/changeOrderBilling.ts'
import { plainSentence } from './gcKernels/lib/valuesInPlace.ts'

type Row = Record<string, unknown>

/** The columns the list reads, as `loadBidChangeOrders` reads them, less the writer and the lines. */
export const CHANGE_ORDER_SELECT =
  'id,estimate_number,title,status,total_cents,created_at,sent_at,acceptor_consented_at,acceptor_printed_name,customer_email,job_ledger_id,bid_id,change_order_fields,customer_attachment_url'
/** The most change orders one read takes: the door's own page. A contract past it says so. */
export const CHANGE_ORDERS_MAX = 200

const dollars = (cents: number | null): number | null => (cents === null ? null : cents / 100)

/** Where each change order stands with its bills, by its id. Null when the lines could not be read. */
export type ChangeOrderBillingRead = Readonly<Record<string, ChangeOrderBilling>> | null

/**
 * The read of the lines that remember a change order, as the screens make it (`loadChangeOrderBilling`): the
 * table, the columns, the filter column and the change orders to ask for. Give it `jobId` for a job's answer,
 * which reads the change orders on that job alone. No id means no read, and every standing is then known: none.
 */
export function changeOrderLinesRead(rows: readonly Row[], jobId?: string): { table: string; select: string; column: string; ids: string[] } {
  return { table: CHANGE_ORDER_LINE_TABLE, select: CHANGE_ORDER_LINE_COLUMNS, column: CHANGE_ORDER_LINE_KEY, ids: changeOrderIdsOnJob(rows as unknown as Array<{ id: string; status: string | null; job_ledger_id: string | null }>, jobId) }
}

/** The standings from the rows that read found, through the kernel. */
export function changeOrderBillingFromRows(lines: readonly Row[]): Record<string, ChangeOrderBilling> {
  return billingFromLineRows(lines as unknown as ChangeOrderLineRow[])
}

/** What the answer says when the lines could not be read: the rows then claim nothing about a bill. */
const BILLS_NOT_READ = 'the lines’ bills could not be read, so a change order on a job says nothing about a bill and reads under Done, as the screens draw it then'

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
    ...(l.billing ? { billing: l.billing.kind } : {}),
    page: l.row ? `/estimates/${l.row.estimate_number}` : null,
  }
}

/**
 * A bid's change orders: the contract's sum as the card draws it and every line in its group, what needs a
 * person first. `rows` are the bid's `estimates` rows of kind `change_order`.
 */
export function bidChangeOrders(bid: Row, rows: readonly Row[], billing?: ChangeOrderBillingRead, now?: Date): Row {
  const list = contractChangeOrders({
    bid: { agreed_value: bid.agreed_value as number | string | null | undefined, bid_value: bid.bid_value as number | string | null | undefined },
    rows: rows as unknown as ContractChangeOrderRow[],
    billing,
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
    ...(billing === null ? { bills: BILLS_NOT_READ } : {}),
    ...(rows.length >= CHANGE_ORDERS_MAX ? { note: `the read stops at ${CHANGE_ORDERS_MAX} rows, so there may be more: read_rows on estimates, bid_id eq and doc_kind eq change_order, reads on` } : {}),
  }
}

/**
 * The columns a job's change orders read: the list's and the typed job column (`contract_job_id`, the migration of
 * punch list #491's PR 7), which the job's kernel reads a job off.
 */
export const JOB_CHANGE_ORDER_SELECT = `${CHANGE_ORDER_SELECT},contract_job_id`

/**
 * The two reads that find a job's change orders, as filters on `estimates`, the same two the job window makes
 * (punch list #511): the rows the typed column gives to the job, and every row on the bid it came from, so each
 * keeps its number on the contract. The database fills the column for a row on a job and for one the field wizard
 * wrote for a job, so neither needs a read of its own.
 */
export function jobChangeOrderReads(jobId: string, bidId: string | null): Array<{ column: string; value: string }> {
  return [{ column: 'contract_job_id', value: jobId }, ...(bidId ? [{ column: 'bid_id', value: bidId }] : [])]
}

/**
 * A job's change orders: its lines in their groups and the job's money line, as the card and the line on the job
 * window's Bill tab draw them (`jobChangeOrders`). `rows` are what the two reads found, repeats and all.
 * `job.revenue` is the job's saved total: the window reads its live lines, which are that figure once saved.
 */
export function jobChangeOrdersOut(job: Row, rows: readonly Row[], billing?: ChangeOrderBillingRead, now?: Date): Row {
  const jobId = String(job.id)
  const total = Number(job.revenue)
  // The kernel reads the typed column as it is.
  const read = rows as unknown as JobChangeOrderReadRow[]
  const { list, money } = jobChangeOrders({
    job: { id: jobId, bidId: typeof job.bid_id === 'string' ? job.bid_id : null },
    rows: read,
    jobTotalCents: job.revenue != null && Number.isFinite(total) ? Math.round(total * 100) : null,
    billing,
    now,
  })
  return {
    source: 'jobChangeOrders — the card and the money line on the job window’s Bill tab',
    count: list.savedCount,
    money: {
      contract: dollars(money.contractCents),
      change_orders_on_the_job: dollars(money.onJobCents),
      on_the_job_count: money.onJobCount,
      on_the_job_not_billed: dollars(money.notBilledCents),
      not_billed_count: money.notBilledCount,
      part_billed_count: money.partBilledCount,
      now: dollars(money.nowCents),
      signed_not_on_the_job: dollars(money.signedCents),
      signed_count: money.signedCount,
      waiting_on_the_customer: dollars(money.waitingCents),
      waiting_count: money.waitingCount,
      now_is: 'jobs_ledger.revenue, the job’s saved total',
    },
    groups: list.groups.map((g) => ({ group: g.label, lines: g.lines.map(lineOut) })),
    ...(billing === null ? { bills: BILLS_NOT_READ } : {}),
    ...(rows.length >= CHANGE_ORDERS_MAX ? { note: `a read stops at ${CHANGE_ORDERS_MAX} rows, so there may be more: read_rows on estimates, doc_kind eq change_order, by job_ledger_id, contract_job_id or bid_id, reads on` } : {}),
  }
}
