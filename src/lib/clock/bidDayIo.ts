/**
 * The bids of the day (punch list #445): the read and the save. The kernels are in `bidDay.ts`.
 */
import { supabase } from '../supabase'
import { DatabaseError, formatErrorMessage, withSupabaseRetry } from '../../utils/errorHandling'
import { bidDayKeptCount, type BidDayEntry, type BidDayPayload } from './bidDay'

/** The signed-in person's own day on bids: today by the company's day, or the day given (YYYY-MM-DD). */
export async function fetchMyBidDay(workDate?: string): Promise<BidDayPayload | null> {
  const data = await withSupabaseRetry(async () => supabase.rpc('get_my_bid_day', workDate ? { p_work_date: workDate } : {}), 'read the bids of the day')
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null
  return data as unknown as BidDayPayload
}

/**
 * Keeps the list the person left. Answers the bids left on it: the entries sent that are not taken off (finding
 * 1027). The server answers every row it wrote, a take-off included, and that is not the count a person reads.
 */
export async function saveMyBidDay(workDate: string, entries: readonly BidDayEntry[]): Promise<number> {
  await withSupabaseRetry(
    async () => supabase.rpc('save_my_bid_day', { p_work_date: workDate, p_entries: entries as unknown as never }),
    'keep the bids of the day',
  )
  return bidDayKeptCount(entries)
}

/** A refusal a table's policy or grant wrote, not the function: its words name a table, never a reason. */
const POLICY_REFUSAL = /row-level security|permission denied/i
/** The codes `save_my_bid_day` raises its own sentences under: a refusal, a list it will not take, a plain raise. */
const KEEP_REFUSAL_CODES: ReadonlySet<string> = new Set(['42501', '22023', 'P0001'])

/**
 * Why the list was not kept, for the toast after *was not kept:* (finding 1044). `save_my_bid_day` refuses in its own
 * sentence, and three of them go out as `42501`, which the app words as *You don't have permission to keep the bids of
 * the day* for every cause. A dev who looks as a person read that over *The list is the person's own. It is not kept
 * while you look as them.* The function's sentence is shown as it was written; anything else reads as it did.
 */
export function bidDayNotKeptReason(e: unknown): string {
  if (e instanceof DatabaseError && e.kind === 'server' && KEEP_REFUSAL_CODES.has(e.code ?? '')) {
    const said = (e.serverMessage ?? '').trim()
    if (said && !POLICY_REFUSAL.test(said)) return said
  }
  return formatErrorMessage(e, 'the save did not go through')
}
