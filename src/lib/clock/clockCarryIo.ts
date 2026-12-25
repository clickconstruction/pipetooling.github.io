/**
 * The read and the write of one person's "clock carries past midnight" switch (`users.clock_carries_past_midnight`,
 * migration `*_clock_carries_past_midnight`). The rule and its words are `clockCarry.ts`.
 *
 * The client and the migration can land in either order. A database from before the migration has no such column:
 * the read then answers null, and the desk draws no row. The generated types learn the column at the regeneration
 * after the push, so the column's name is written here by hand.
 */
import { supabase } from '../supabase'
import type { ClockCarryPair } from './clockCarry'

/** A PostgREST answer that means "that column is not there": 42703 from Postgres, PGRST204 from the schema cache. */
function columnIsMissing(error: { code?: string | null; message?: string | null }): boolean {
  if (error.code === '42703' || error.code === 'PGRST204') return true
  return /column .* does not exist|could not find the .* column/i.test(error.message ?? '')
}

/** Whether the person's clock carries past midnight. Null when this database does not have the switch yet. */
export async function fetchClockCarry(userId: string): Promise<boolean | null> {
  const { data, error } = await supabase.from('users').select('clock_carries_past_midnight' as never).eq('id', userId).limit(1)
  if (error) {
    if (columnIsMissing(error)) return null
    throw error
  }
  const row = ((data ?? []) as unknown as Array<{ clock_carries_past_midnight: boolean | null }>)[0]
  if (!row) return null
  return row.clock_carries_past_midnight === true
}

/** Turn the switch on or off. The database refuses anyone outside the office, and a person on their own account. */
export async function setClockCarry(userId: string, on: boolean): Promise<void> {
  const { data, error } = await supabase.from('users').update({ clock_carries_past_midnight: on } as never).eq('id', userId).select('id')
  if (error) throw error
  if (!data?.[0]) throw new Error('That did not save. You may not have permission to change this account.')
}

/**
 * Which sessions the midnight carry opened, from a work date on, for the approver's chips: each row is the session
 * the app opened and the session it follows. One person's when `userId` is given. The chips are optional, so a read
 * that fails for any reason, a database without the column among them, answers no rows and the queue stands.
 */
export async function fetchClockCarryPairs(args: { fromWorkDate: string; userId?: string | null }): Promise<ClockCarryPair[]> {
  try {
    let q = supabase
      .from('clock_sessions')
      .select('id, carried_from_session_id' as never)
      .not('carried_from_session_id' as never, 'is', null)
      .gte('work_date', args.fromWorkDate)
    if (args.userId) q = q.eq('user_id', args.userId)
    const { data, error } = await q.limit(1000)
    if (error) return []
    return ((data ?? []) as unknown as ClockCarryPair[]).filter((r) => Boolean(r.id) && Boolean(r.carried_from_session_id))
  } catch {
    return []
  }
}
