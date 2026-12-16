/**
 * Job accounts, the reads (punch list #463, step 3): the rows `list_bid_job_account_strip` answers for a set of
 * bids, and the count of won bids whose job still owes a supply house an account. Each throws when its read is
 * refused or fails, so a caller that draws a count can say so. The Bid Board's hook
 * (`useBidBoardJobAccountStrips`) reads through `loadBidJobAccountStripRows` and still takes a failure for no
 * rows. The Console reads `loadJobAccountsMissing`: every won or started bid, in every trade, as the board counts
 * them with its trade pill cleared, through the board's own kernel (`bidBoardJobAccounts.ts`).
 */
import { withSupabaseRetry } from '../../utils/errorHandling'
import { supabase } from '../supabase'
import { fetchAllRows } from '../supabasePaging'
import { groupStripRowsByBid, jobAccountsMissing, type JobAccountsMissing } from './bidBoardJobAccounts'
import type { BidJobAccountRow } from './bidJobAccountRow'

/** The outcomes a bid's job account is asked for under: the job-created trigger moves a won bid to Started. */
export const JOB_ACCOUNT_OUTCOMES = ['won', 'started_or_complete'] as const

/** Each house's account on the jobs these bids became. No bids, no read. */
export async function loadBidJobAccountStripRows(bidIds: readonly string[]): Promise<BidJobAccountRow[]> {
  if (bidIds.length === 0) return []
  const { data, error } = await supabase.rpc('list_bid_job_account_strip', { p_bid_ids: [...bidIds] })
  if (error) throw error
  return (data ?? []) as BidJobAccountRow[]
}

/** Every won or started bid the reader may see, in every trade, less the ones adopted into another bid's package. */
export async function loadWonBidIds(): Promise<string[]> {
  const rows = await fetchAllRows(
    async (from, to) => ({
      data: (await withSupabaseRetry(async () => supabase.from('bids').select('id').is('adopted_into_bid_id', null).in('outcome', [...JOB_ACCOUNT_OUTCOMES]).order('id').range(from, to), 'won bids for job accounts')) as Array<{ id: string }> | null,
      error: null,
    }),
    'won bids for job accounts',
  )
  return rows.map((r) => r.id)
}

/** The won bids whose job still owes a house an account, and how many accounts that is. */
export async function loadJobAccountsMissing(): Promise<JobAccountsMissing> {
  const bidIds = await loadWonBidIds()
  return jobAccountsMissing(bidIds, groupStripRowsByBid(await loadBidJobAccountStripRows(bidIds)))
}
