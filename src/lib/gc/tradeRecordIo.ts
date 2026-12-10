/**
 * A likely finish (punch list #505, PR 2): the read of each company's weeks on the jobs we have finished. One call
 * to `gc_trade_weeks_on_closed_jobs`, which answers the GC office team alone and counts only. Nothing here decides
 * anything: `schedule/likelyFinish.ts` does.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../supabase'
import { checkSupabaseError } from '../../utils/errorHandling'
import { tradeRecordFromRows, type TradeRecord } from './schedule/likelyFinish'

// Untyped until the types regenerate after 20261210202000's push: the typed client refuses a name it does not know.
const db = supabase as unknown as SupabaseClient

export async function fetchTradeRecord(): Promise<TradeRecord[]> {
  const result = await db.rpc('gc_trade_weeks_on_closed_jobs')
  checkSupabaseError(result, "load the trades' weeks on finished jobs")
  return tradeRecordFromRows(result.data)
}
