/**
 * A GC's margin report (punch list #485, step 5, the card's call 4): a GC's bids as the kernel's rows.
 *
 * A bid is the company's when the company is its customer, when the bid was sent to it among others (`bid_gcs`),
 * or when the bid names a builder of the company's own name (`bids_gc_builders`, the older list). A bid's date is
 * the day it was sent, else the day its row was made, and bids count from the same day jobs do. A bid sent to
 * several GCs counts whole on each one's report: the hours were spent to bid that GC's work.
 *
 * Pure. `fetchGcMarginBids.ts` reads the rows.
 */
import { calendarYmdInAppTzFromIso } from '../../utils/dateUtils'
import { isZzTestName } from '../jobs/zzTestJobSweep'
import type { MarginJobCrew } from './gcMarginCrew'
import type { MarginBidOutcome, MarginBidRow } from './gcMarginReport'

export type MarginLedgerBid = {
  id: string
  project_name: string | null
  outcome: string | null
  bid_date_sent: string | null
  created_at: string | null
  /** The trade's name (`service_types.name`). Null when it did not read. */
  trade: string | null
}

/** Won, lost, or neither yet: a bid that became a job counts as won. */
export function marginBidOutcome(outcome: string | null | undefined): MarginBidOutcome {
  if (outcome === 'won' || outcome === 'started_or_complete') return 'won'
  if (outcome === 'lost') return 'lost'
  return 'open'
}

/** The day a bid counts from: the day it was sent, else the day its row was made. */
export function marginBidYmd(bid: Pick<MarginLedgerBid, 'bid_date_sent' | 'created_at'>): string | null {
  const sent = (bid.bid_date_sent ?? '').slice(0, 10)
  if (/^\d{4}-\d{2}-\d{2}$/.test(sent)) return sent
  return bid.created_at ? calendarYmdInAppTzFromIso(bid.created_at) : null
}

/** The bids without ZZ test bids, for every reader but a dev who shows them, as the jobs are kept. */
export function marginBidsWithoutZz<T extends Pick<MarginLedgerBid, 'project_name'>>(bids: ReadonlyArray<T>, companyName: string | null | undefined, hideZz: boolean): T[] {
  if (!hideZz) return [...bids]
  if (isZzTestName(companyName)) return []
  return bids.filter((b) => !isZzTestName(b.project_name))
}

/**
 * The kernel's rows: every bid dated on or after `fromYmd` (null counts every bid), with the hours clocked on it
 * and what they cost. A bid with no date is left off, as a job with none is.
 */
export function marginBidRows(bids: ReadonlyArray<MarginLedgerBid>, crew: ReadonlyMap<string, MarginJobCrew>, fromYmd: string | null): MarginBidRow[] {
  const out: MarginBidRow[] = []
  for (const b of bids) {
    const on = marginBidYmd(b)
    if (!on || (fromYmd && on < fromYmd)) continue
    const c = crew.get(b.id)
    out.push({ id: b.id, trade: (b.trade ?? '').trim() || 'Trade not set', outcome: marginBidOutcome(b.outcome), hours: Math.round((c?.hours ?? 0) * 100) / 100, wages: Math.round((c?.wages ?? 0) * 100) / 100 })
  }
  return out
}
