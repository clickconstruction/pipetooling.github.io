/**
 * GC mode, punch list #507, decision 7: the Dashboard's read of the unsigned change orders about to stop a crew.
 * Three small reads, and most loads end at the first with nothing: the unsigned change orders through the office's
 * view, what they hold, and the held lines' bars. Nothing here decides anything: `holdsStopCrewRead.ts` does.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../supabase'
import { checkSupabaseError } from '../../utils/errorHandling'
import type { GcHoldsStopCrew } from '../needsYou/gcHoldsStopCrew'
import { loadGcChangeOrderHolds } from './changeOrderHoldsIo'
import { HOLD_STOP_CREW_BAR_COLUMNS, HOLD_STOP_CREW_CHANGE_ORDER_COLUMNS, HOLD_STOP_CREW_STATUSES, heldLinesToRead, holdsStoppingCrew, type HoldStopCrewBar, type HoldStopCrewChangeOrder } from './holdsStopCrewRead'

// The office's view is not in the generated types (the precedent is `changeOrderOfficeIo.ts`).
const db = supabase as unknown as SupabaseClient

const IN_CHUNK = 100

export async function loadGcHoldsStopCrew(today: string): Promise<GcHoldsStopCrew> {
  const unsigned = await db.from('gc_change_orders_office').select(HOLD_STOP_CREW_CHANGE_ORDER_COLUMNS).in('status', [...HOLD_STOP_CREW_STATUSES])
  checkSupabaseError(unsigned, 'load the unsigned change orders')
  const changeOrders = (unsigned.data ?? []) as unknown as HoldStopCrewChangeOrder[]
  if (changeOrders.length === 0) return { rows: [] }
  const tables = await loadGcChangeOrderHolds(changeOrders.map((c) => c.id))
  const lines = heldLinesToRead(changeOrders, tables)
  if (lines.length === 0) return { rows: [] }
  const bars: HoldStopCrewBar[] = []
  for (let i = 0; i < lines.length; i += IN_CHUNK) {
    const read = await supabase.from('gc_schedule_activities').select(HOLD_STOP_CREW_BAR_COLUMNS).in('scope_item_id', lines.slice(i, i + IN_CHUNK))
    checkSupabaseError(read, 'load the held work on the schedule')
    bars.push(...((read.data ?? []) as unknown as HoldStopCrewBar[]))
  }
  return holdsStoppingCrew(today, changeOrders, tables, bars)
}
