/**
 * *CO* and a number in the header's search (punch list #491, PR 9).
 *
 * A change order is an `estimates` row of kind `change_order`, so the box already found one by its number and
 * its title, drawn as an estimate. What it could not do is read *CO 315*, or find a change order by its job.
 * This kernel reads the words after *CO* or *change order* two ways at once: as the change order's own number
 * (its estimate number, the one its page's address carries), and as words to find a job or a bid by, whose
 * change orders are then listed. `changeOrderSearchIo.ts` makes the reads.
 *
 * Pure. A hit is drawn as the box's estimate row and opens `/estimates/N`.
 */
import { contractChangeOrders, changeOrderWhat, type ContractChangeOrderRow } from './contractChangeOrders'
import { formatUnifiedResultSplit, type BidSearchResult, type JobSearchResult, type UnifiedSearchResult } from '../../utils/unifiedJobBidSearch'
import type { LedgerPrefixMap } from '../ledgerDisplayPrefixes'
import { isZzTestName } from '../jobs/zzTestJobSweep'

export type ChangeOrderQuery = {
  /** The number typed after *CO*, when the words are a number alone. Null for any other words. */
  number: number | null
  /** The words after *CO*, to find a job or a bid by. */
  text: string
}

/** *CO*, *C.O.* or *change order(s)*, then a number or words. *co* inside a word (*copper*) is not it. */
const LEAD = /^\s*(?:change\s*orders?|c\.?o\.?)(?=$|[\s#:-]|\d)\s*[#:-]?\s*(.*)$/i
/** The most digits a number takes: an estimate number is a Postgres integer. */
const NUMBER = /^#?\s*(\d{1,9})$/

/**
 * What the box's words ask of the change orders, or null when they do not ask. *CO 315*, *co315*, *CO #315*
 * and *change order 315* are the number 315. *CO BP648* and *change order Maple* are words. *CO* alone asks
 * nothing, and neither does one letter.
 */
export function changeOrderQuery(q: string): ChangeOrderQuery | null {
  const m = LEAD.exec(q ?? '')
  if (!m) return null
  const text = (m[1] ?? '').trim()
  if (text === '') return null
  const n = NUMBER.exec(text)
  if (n) return { number: Number(n[1]), text: n[1]! }
  return text.length >= 2 ? { number: null, text } : null
}

/** A change order as the search reads it off `estimates`. */
export type ChangeOrderSearchRow = Pick<ContractChangeOrderRow, 'id' | 'estimate_number' | 'title' | 'status' | 'job_ledger_id' | 'change_order_fields'> & {
  bid_id: string | null
  /** The job it is for (`estimates.contract_job_id`), whether or not it is on the job yet. */
  contract_job_id: string | null
  customer: { name: string | null } | null
}

export type ChangeOrderSearchRead = {
  rows: ReadonlyArray<ChangeOrderSearchRow>
  /** The jobs and the bids the words found, which name what a change order is for. */
  jobs: ReadonlyArray<JobSearchResult>
  bids: ReadonlyArray<BidSearchResult>
}

export const NO_CHANGE_ORDER_HITS: ChangeOrderSearchRead = { rows: [], jobs: [], bids: [] }

/** The most rows the box lists. */
export const CHANGE_ORDER_SEARCH_LIMIT = 12

const BLANK = { total_cents: null, created_at: null, sent_at: null, acceptor_consented_at: null, acceptor_printed_name: null, customer_email: null, customer_attachment_url: null }

/** Where a change order stands, in the list's own word (*Draft*, *Sent*, *Signed*, *On the job*, …). */
function stateWord(row: ChangeOrderSearchRow): string {
  return contractChangeOrders({ bid: {}, rows: [{ ...BLANK, ...row }] }).lines[0]?.stateWord ?? ''
}

/**
 * The rows the box draws, the number's own change order first and then the newest. Each is an estimate row:
 * *Change order · what changed*, then where it stands and the job or the bid it is for. A change order whose
 * job and bid the words did not find says its customer instead.
 */
export function changeOrderSearchResults(query: ChangeOrderQuery, read: ChangeOrderSearchRead, prefixMap: LedgerPrefixMap): Extract<UnifiedSearchResult, { source: 'estimate' }>[] {
  const jobs = new Map(read.jobs.map((j) => [j.id, formatUnifiedResultSplit({ source: 'job', ...j }, prefixMap).title]))
  const bids = new Map(read.bids.map((b) => [b.id, formatUnifiedResultSplit({ source: 'bid', ...b }, prefixMap).title]))
  const seen = new Set<string>()
  const rows = read.rows.filter((r) => (seen.has(r.id) ? false : (seen.add(r.id), true)))
  const own = (r: ChangeOrderSearchRow) => (query.number !== null && r.estimate_number === query.number ? 0 : 1)
  return [...rows]
    .sort((a, b) => own(a) - own(b) || b.estimate_number - a.estimate_number)
    .slice(0, CHANGE_ORDER_SEARCH_LIMIT)
    .map((r) => {
      const customer = (r.customer?.name ?? '').trim()
      const where = jobs.get(r.contract_job_id ?? '') ?? jobs.get(r.job_ledger_id ?? '') ?? bids.get(r.bid_id ?? '') ?? customer
      return {
        source: 'estimate' as const,
        id: r.id,
        estimate_number: r.estimate_number,
        title: `Change order · ${changeOrderWhat(r)}`,
        customer_name: customer,
        subtitle: [stateWord(r), where].filter(Boolean).join(' · ') || null,
      }
    })
}

/**
 * The change orders the box may draw on a device that hides ZZ test jobs, and how many it left out (finding 1073:
 * *CO 234* drew no change order row and no line said one was hidden, since the box's count of hidden rows added jobs
 * and customers and never a change order). A ZZ Test customer's change orders stay out wherever its jobs and its
 * name do: by the customer's name, and by the job it is for when the shared ids name it. A change order read twice
 * is counted once. With `hide` false every row is handed back and none is counted.
 */
export function withoutZzTestChangeOrders<R extends Pick<ChangeOrderSearchRow, 'id' | 'contract_job_id' | 'customer'>>(
  rows: ReadonlyArray<R>,
  hide: boolean,
  zzJobIds: ReadonlySet<string> | null,
): { rows: R[]; hidden: number } {
  if (!hide) return { rows: [...rows], hidden: 0 }
  const isZz = (r: R) => isZzTestName(r.customer?.name) || Boolean(r.contract_job_id && zzJobIds?.has(r.contract_job_id))
  return { rows: rows.filter((r) => !isZz(r)), hidden: new Set(rows.filter(isZz).map((r) => r.id)).size }
}

/** The box's rows with the change orders first, and no estimate row drawn twice. */
export function withChangeOrderHits<T extends { source: string; id: string }>(hits: ReadonlyArray<T>, rest: ReadonlyArray<T>): T[] {
  const ids = new Set(hits.map((h) => h.id))
  return [...hits, ...rest.filter((r) => !(r.source === 'estimate' && ids.has(r.id)))]
}
