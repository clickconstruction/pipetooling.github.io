/**
 * The read and the save behind what a person said of a day's quiet time (punch list #475, pick 3). The rules are in
 * `bidDaySaid.ts`, and the database's are in the migration `bid_day_said_stretches`. Row policies decide who gets
 * rows back: the person, a dev, payroll access and the office.
 */
import { supabase } from '../supabase'
import { withSupabaseRetry } from '../../utils/errorHandling'
import type { SaidStretchDbRow, SayStretchArgs } from './bidDaySaid'

const USERS_A_READ = 100

/** What these people said of the days from one day to another. */
export async function fetchSaidStretches(userIds: readonly string[], fromDay: string, toDay: string): Promise<SaidStretchDbRow[]> {
  const ids = [...new Set(userIds.filter(Boolean))]
  const out: SaidStretchDbRow[] = []
  for (let i = 0; i < ids.length; i += USERS_A_READ) {
    const part = ids.slice(i, i + USERS_A_READ)
    const data = await withSupabaseRetry(
      async () =>
        supabase
          .from('bid_day_said_stretches')
          .select('user_id, work_date, from_at, to_at, bid_id')
          .in('user_id', part)
          .gte('work_date', fromDay)
          .lte('work_date', toDay)
          .order('from_at', { ascending: true }),
      'read where the quiet time of the day went',
    )
    out.push(...(data ?? []))
  }
  return out
}

/** Saves what the signed-in person said of one stretch of their own day. A refusal is thrown with its reason. */
export async function saveSaidStretch(args: SayStretchArgs): Promise<void> {
  // The generated types take a bid that is left out, never a null one.
  const { error } = await supabase.rpc('save_my_bid_day_stretch', { ...args, p_bid: args.p_bid ?? undefined })
  if (error) throw error
}
