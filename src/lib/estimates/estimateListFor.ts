/**
 * The Estimates list's *For* column (punch list #491, row 3's last piece): a change order names
 * the bid it rides on and the job it went on, each a door. A change order tied to neither says so,
 * because that is the stray one **Put it on a bid** is for. A plain estimate has no *For*: its job
 * already reads in the Status column.
 */
import { bidChangeOrderHref, bidDoorWords, jobDoorWords } from '../changeOrders/changeOrderContractStrip'
import { isChangeOrderDocKind } from '../estimateChangeOrder'
import type { LedgerPrefixMap } from '../ledgerDisplayPrefixes'

/** The bid as the list reads it beside the row. */
export type EstimateListForBid = {
  id: string
  bid_number: string | null
  project_name: string | null
  service_type_id: string | null
}

/** The job as the list reads it beside the row. Only the number is sure: an older read carried nothing else. */
export type EstimateListForJob = {
  hcp_number: string | null
  click_number?: string | null
  job_name?: string | null
  service_type_id?: string | null
}

/** The slice of a list row the *For* column reads. */
export type EstimateListForRow = {
  doc_kind: string | null
  bid_id: string | null
  job_ledger_id: string | null
  bids?: EstimateListForBid | null
  jobs_ledger?: EstimateListForJob | null
}

export type EstimateListForDoor = {
  kind: 'bid' | 'job'
  /** The word before the door: Bid, Job. */
  label: string
  /** The door's own words: the number and the name. */
  words: string
  href: string
}

/** What a row's *For* cell holds: nothing (a plain estimate), its doors, or the words for a change order tied to nothing. */
export type EstimateListFor =
  | { kind: 'none' }
  | { kind: 'doors'; doors: EstimateListForDoor[] }
  | { kind: 'stray'; words: string }

/**
 * The least width the table holds for the column (finding 1062): a door's words break anywhere, so a
 * table with no floor squeezed the column to 62 px and stood a bid's door five lines tall.
 */
export const ESTIMATE_LIST_FOR_MIN_WIDTH = '14rem'

/** The words on a change order that is on no bid and no job. */
export const ESTIMATE_LIST_FOR_STRAY_WORDS = 'not on a bid yet'

/** A row's *For*: the bid first, then the job, as a contract reads. */
export function estimateListFor(row: EstimateListForRow, prefixes: LedgerPrefixMap): EstimateListFor {
  if (!isChangeOrderDocKind(row.doc_kind)) return { kind: 'none' }
  const doors: EstimateListForDoor[] = []
  const bid = row.bids ?? null
  // A bid the reader may not open comes back empty: no door is better than a door that refuses.
  if (row.bid_id && bid) {
    doors.push({ kind: 'bid', label: 'Bid', words: bidDoorWords(bid, prefixes), href: bidChangeOrderHref(bid.id) })
  }
  if (row.job_ledger_id) {
    const job = row.jobs_ledger ?? null
    doors.push({
      kind: 'job',
      label: 'Job',
      words: jobDoorWords(
        {
          hcp_number: job?.hcp_number ?? null,
          click_number: job?.click_number ?? null,
          job_name: job?.job_name ?? null,
          service_type_id: job?.service_type_id ?? null,
        },
        prefixes,
      ),
      href: `/jobs?edit=${encodeURIComponent(row.job_ledger_id)}`,
    })
  }
  if (doors.length > 0) return { kind: 'doors', doors }
  // On a bid the reader cannot open it is not stray, so the cell stays quiet.
  if (row.bid_id) return { kind: 'none' }
  return { kind: 'stray', words: ESTIMATE_LIST_FOR_STRAY_WORDS }
}

/** The list draws the column only when a row has something to put in it. */
export function estimateListShowsFor(rows: readonly EstimateListForRow[]): boolean {
  return rows.some((r) => isChangeOrderDocKind(r.doc_kind))
}
