/**
 * GC mode, punch list #507, PR 1b: where the work a change order holds talks to the database. It reads the two tables
 * of migration 20261210062159 (`gc_change_order_holds`, `gc_change_order_hold_lifts`), which the office team reads and
 * the money team writes, and carries the ticks to `gc_set_change_order_holds`, which refuses in words. A draft's first
 * ticks ride its own write (`draftChangeOrder`, `gcIo.ts`). Nothing here decides anything: `changeOrderHolds.ts` does.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../supabase'
import { checkSupabaseError, formatErrorMessage } from '../../utils/errorHandling'
import {
  CHANGE_ORDER_HOLD_COLUMNS,
  CHANGE_ORDER_HOLD_LIFT_COLUMNS,
  NO_CHANGE_ORDER_HOLDS,
  holdsPayload,
  type ChangeOrderHoldLiftRow,
  type ChangeOrderHoldRow,
  type ChangeOrderHoldTables,
} from './changeOrderHolds'

// Untyped until the types regenerate after 20261210062159's push: the two tables and the function are not in them yet,
// and the typed client refuses a name it does not know (the precedent is `changeOrderOfficeIo.ts`).
const db = supabase as unknown as SupabaseClient

/** Ids an `.in()` filter takes at once, so a long list never makes a request line too long. */
const IN_CHUNK = 100

/**
 * What these change orders hold, and the ones the office let start. By change order, never by job: the office team
 * reads the change orders through a view, so the tables are not joined to them here. None given: no read.
 */
export async function loadGcChangeOrderHolds(changeOrderIds: readonly string[]): Promise<ChangeOrderHoldTables> {
  const holds: ChangeOrderHoldRow[] = []
  const lifts: ChangeOrderHoldLiftRow[] = []
  for (let i = 0; i < changeOrderIds.length; i += IN_CHUNK) {
    const chunk = changeOrderIds.slice(i, i + IN_CHUNK)
    const [held, lifted] = await Promise.all([
      db.from('gc_change_order_holds').select(CHANGE_ORDER_HOLD_COLUMNS).in('change_order_id', chunk),
      db.from('gc_change_order_hold_lifts').select(CHANGE_ORDER_HOLD_LIFT_COLUMNS).in('change_order_id', chunk),
    ])
    checkSupabaseError(held, 'load the work the change orders hold')
    checkSupabaseError(lifted, 'load the change orders let start')
    holds.push(...((held.data ?? []) as unknown as ChangeOrderHoldRow[]))
    lifts.push(...((lifted.data ?? []) as unknown as ChangeOrderHoldLiftRow[]))
  }
  return { holds, lifts }
}

/** The words a soft read says when it failed, before the reason. */
export const HOLDS_NOT_READ = 'The work the change orders hold did not load.'

/**
 * The same read for a screen that must draw without it (the Schedule, the Change orders window): a failure answers no
 * holds and says why, so the screen draws whole and tells the reader what is missing.
 */
export async function loadGcChangeOrderHoldsSoft(changeOrderIds: readonly string[]): Promise<{ tables: ChangeOrderHoldTables; problem: string | null }> {
  try {
    return { tables: await loadGcChangeOrderHolds(changeOrderIds), problem: null }
  } catch (e) {
    return { tables: NO_CHANGE_ORDER_HOLDS, problem: formatErrorMessage(e, HOLDS_NOT_READ) }
  }
}

/**
 * The ticks on a draft or a sent change order: the lines given replace the ones it held, and none clears them. The
 * money team's. The function refuses in words once it is signed or declined, and a line of another job.
 */
export async function setChangeOrderHolds(changeOrderId: string, lineIds: readonly string[]): Promise<void> {
  const result = await db.rpc('gc_set_change_order_holds', { p_change_order_id: changeOrderId, p_lines: holdsPayload(lineIds) })
  checkSupabaseError(result, 'keep the work the change order holds')
}

/**
 * **Let it start** (punch list #507, PR 2): the work a draft or a sent change order holds may start before the customer
 * signs, with the reason. The money team's. The function keeps the reason and the caller's name once, and refuses a
 * second press in words.
 */
export async function letChangeOrderStart(changeOrderId: string, reason: string): Promise<void> {
  const result = await db.rpc('gc_let_change_order_start', { p_change_order_id: changeOrderId, p_reason: reason.trim() })
  checkSupabaseError(result, 'let the work start')
}
