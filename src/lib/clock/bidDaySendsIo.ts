/**
 * When the bids of a day were sent (punch list #475): the read behind the rule that a sent bid stops earning quiet
 * time. A bid says the day it first went out, and each send row says when it was written, which gives the day a time.
 * The kernel is `bidDayStops` in `bidDaySpread.ts`. Row policies decide who gets rows back. A reader who gets none
 * still has the bid's own day, so a bid sent that day stops at its last touch.
 */
import { supabase } from '../supabase'
import { withSupabaseRetry } from '../../utils/errorHandling'

export type BidSendRow = { bid_id: string; sent_on: string; created_at: string }

const IDS_A_READ = 100

/** The send rows of these bids. Asked only for bids sent on a day on screen, so most pages make no read. */
export async function fetchBidSends(bidIds: readonly string[]): Promise<BidSendRow[]> {
  const ids = [...new Set(bidIds.filter(Boolean))]
  const out: BidSendRow[] = []
  for (let i = 0; i < ids.length; i += IDS_A_READ) {
    const part = ids.slice(i, i + IDS_A_READ)
    const data = await withSupabaseRetry(
      async () => supabase.from('bid_version_sends').select('bid_id, sent_on, created_at').in('bid_id', part).order('created_at', { ascending: true }),
      'read when the bids of the day were sent',
    )
    out.push(...((data ?? []) as BidSendRow[]))
  }
  return out
}
