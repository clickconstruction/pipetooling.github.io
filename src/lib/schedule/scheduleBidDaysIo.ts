/**
 * The bids of a day on the Schedule (punch list #469, step 6): the read. `list_schedule_bid_days` answers, for the
 * days asked, the kept bids of each person with a block on the office job that day, to the roles the Schedule page
 * opens for. It hands out no size and no time of day. Throws the read's error.
 */
import { supabase } from '../supabase'
import { withSupabaseRetry } from '../../utils/errorHandling'
import type { ScheduleBidDayRow } from './scheduleBidDays'

export async function loadScheduleBidDays(fromYmd: string, toYmd: string): Promise<ScheduleBidDayRow[]> {
  if (!fromYmd || !toYmd) return []
  const data = await withSupabaseRetry(
    async () => supabase.rpc('list_schedule_bid_days', { p_from: fromYmd, p_to: toYmd }),
    'read the bids of the days on the schedule',
  )
  return (data ?? []) as ScheduleBidDayRow[]
}
