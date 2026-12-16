/**
 * The reads behind People → Overhead's move of split office hours under their bids (punch list #475, P7). The
 * kernel is `overheadBidSplit.ts`.
 *
 * Two reads. `list_bid_hours` for every bid the reader can open, of which the split rows are kept. Then the
 * sessions of the split's people from the split's first day on, for which login each session is: an Overhead line
 * names its session and not its login. A reader who is answered no split makes the first read only.
 *
 * A failed read answers nothing to move, so Overhead draws that time as office labor, as it did before.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '../types/database'
import type { BidHoursRow } from './bids/bidHours'
import { fetchAllRows } from './supabasePaging'
import { splitSessionRead } from './overheadBidSplit'
import { loadBidHoursForOpenBids } from '../utils/teamLaborBidHours'

export type OverheadBidSplit = {
  /** The split rows of `list_bid_hours`, a person a day a bid. */
  rows: BidHoursRow[]
  /** `clock_sessions.id` → `user_id`, for the sessions of the split's people. */
  userIdBySession: ReadonlyMap<string, string>
}

/** Nothing to move. */
export const OVERHEAD_BID_SPLIT_NONE: OverheadBidSplit = { rows: [], userIdBySession: new Map() }

export async function loadOverheadBidSplit(
  client: SupabaseClient<Database>,
  loadHours: (client: SupabaseClient<Database>) => Promise<BidHoursRow[]> = loadBidHoursForOpenBids,
): Promise<OverheadBidSplit> {
  try {
    const rows = (await loadHours(client)).filter((r) => r.kind === 'split')
    const ask = splitSessionRead(rows)
    if (!ask) return OVERHEAD_BID_SPLIT_NONE
    const sessions = (await fetchAllRows(
      (from, to) => client.from('clock_sessions').select('id, user_id').in('user_id', ask.userIds).gte('work_date', ask.fromYmd).order('id').range(from, to),
      'load the sessions of days split onto bids',
    )) as Array<{ id: string; user_id: string }>
    return { rows, userIdBySession: new Map(sessions.map((s) => [s.id, s.user_id])) }
  } catch {
    return OVERHEAD_BID_SPLIT_NONE
  }
}
