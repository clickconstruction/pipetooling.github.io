// A contract's change orders through the dev seat (punch list #491, PR 9): `get_bid` and `get_job` answer them
// through the list's own kernels (`lib/changeOrders/contractChangeOrders.ts` and the job window's
// `jobChangeOrders.ts`, bundled from the kernel copy), so where a change order stands on the seat is where it
// stands on Bids → Change Order and on the job window's Bill tab. A change order is an
// `estimates` row of kind `change_order`. Nothing here reads the network.

import { contractChangeOrders, type ContractChangeOrderLine, type ContractChangeOrderRow } from './gcKernels/lib/changeOrders/contractChangeOrders.ts'
import { fieldWriteUpJobId, jobChangeOrders, type JobChangeOrderReadRow } from './gcKernels/lib/changeOrders/jobChangeOrders.ts'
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

/**
 * The columns a job's change orders read: the list's, the wizard's marker (`field_write_up`, which the job's kernel
 * reads a job off) and the typed job column (`contract_job_id`, the migration of punch list #491's PR 7).
 */
export const JOB_CHANGE_ORDER_SELECT = `${CHANGE_ORDER_SELECT},field_write_up,contract_job_id`

/**
 * The three reads that find a job's change orders, as filters on `estimates`: the rows on the job, the rows written
 * for it, and every row on the bid it came from, so each keeps its number on the contract. The job window finds the
 * second kind by the wizard's marker, a path inside a JSON column, which the door does not filter on. The typed
 * column holds the same job (the migration filled it from the marker), so the seat reads by it.
 */
export function jobChangeOrderReads(jobId: string, bidId: string | null): Array<{ column: string; value: string }> {
  return [{ column: 'job_ledger_id', value: jobId }, { column: 'contract_job_id', value: jobId }, ...(bidId ? [{ column: 'bid_id', value: bidId }] : [])]
}

/**
 * A job's change orders: its lines in their groups and the job's money line, as the card and the line on the job
 * window's Bill tab draw them (`jobChangeOrders`). `rows` are what the three reads found, repeats and all.
 * `job.revenue` is the job's saved total: the window reads its live lines, which are that figure once saved.
 */
export function jobChangeOrdersOut(job: Row, rows: readonly Row[], now?: Date): Row {
  const jobId = String(job.id)
  const total = Number(job.revenue)
  // A row the typed column gives to a job, with no marker of its own, is that job's: say so in the kernel's own terms.
  const read = rows.map((r) => (fieldWriteUpJobId(r.field_write_up) || typeof r.contract_job_id !== 'string' ? r : { ...r, field_write_up: { job: { id: r.contract_job_id } } })) as unknown as JobChangeOrderReadRow[]
  const { list, money } = jobChangeOrders({
    job: { id: jobId, bidId: typeof job.bid_id === 'string' ? job.bid_id : null },
    rows: read,
    jobTotalCents: job.revenue != null && Number.isFinite(total) ? Math.round(total * 100) : null,
    now,
  })
  return {
    source: 'jobChangeOrders — the card and the money line on the job window’s Bill tab',
    count: list.savedCount,
    money: {
      contract: dollars(money.contractCents),
      change_orders_on_the_job: dollars(money.onJobCents),
      on_the_job_count: money.onJobCount,
      now: dollars(money.nowCents),
      signed_not_on_the_job: dollars(money.signedCents),
      signed_count: money.signedCount,
      waiting_on_the_customer: dollars(money.waitingCents),
      waiting_count: money.waitingCount,
      now_is: 'jobs_ledger.revenue, the job’s saved total',
    },
    groups: list.groups.map((g) => ({ group: g.label, lines: g.lines.map(lineOut) })),
    ...(rows.length >= CHANGE_ORDERS_MAX ? { note: `a read stops at ${CHANGE_ORDERS_MAX} rows, so there may be more: read_rows on estimates, doc_kind eq change_order, by job_ledger_id, contract_job_id or bid_id, reads on` } : {}),
  }
}
