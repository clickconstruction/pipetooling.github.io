/**
 * GC mode, punch list #507, decision 7: which unsigned change orders are about to stop a crew, from stored facts
 * alone, for the Dashboard's Needs you (`needsYou/gcHoldsStopCrew.ts` says why it is not the row's own rule).
 * Pure; `holdsStopCrewIo.ts` reads.
 */
import type { GcHoldStopCrewRow, GcHoldsStopCrew } from '../needsYou/gcHoldsStopCrew'
import { CHANGE_ORDER_HOLD_LATE_DAYS, type ChangeOrderHoldTables } from './changeOrderHolds'
import { daysBetween } from './schedule/network'

/** An unsigned change order, as the office's view holds it. */
export type HoldStopCrewChangeOrder = { id: string; project_id: string; number: number; status: string }
/** A held line's bar, as `gc_schedule_activities` holds it. */
export type HoldStopCrewBar = { scope_item_id: string | null; start: string; actual_finish: string | null }

export const HOLD_STOP_CREW_CHANGE_ORDER_COLUMNS = 'id, project_id, number, status'
export const HOLD_STOP_CREW_BAR_COLUMNS = 'scope_item_id, start, actual_finish'
/** A change order holds work while it is one of these (`changeOrderHoldsWork`). */
export const HOLD_STOP_CREW_STATUSES = ['draft', 'sent'] as const

/**
 * The change orders about to stop a crew, the soonest first. One counts when it is a draft or sent, the office has
 * not let it start, and a bar it holds has no real finish day and is planned to start in three days or fewer.
 */
export function holdsStoppingCrew(today: string, changeOrders: readonly HoldStopCrewChangeOrder[], tables: ChangeOrderHoldTables, bars: readonly HoldStopCrewBar[]): GcHoldsStopCrew {
  const lifted = new Set(tables.lifts.map((l) => l.change_order_id))
  // A line's soonest bar still to do. A line with no bar on the schedule stops nobody.
  const startOf = new Map<string, string>()
  for (const b of bars) {
    if (!b.scope_item_id || b.actual_finish) continue
    const had = startOf.get(b.scope_item_id)
    if (!had || b.start < had) startOf.set(b.scope_item_id, b.start)
  }
  const rows: GcHoldStopCrewRow[] = []
  for (const co of changeOrders) {
    if (!(HOLD_STOP_CREW_STATUSES as readonly string[]).includes(co.status) || lifted.has(co.id)) continue
    const starts = tables.holds.filter((h) => h.change_order_id === co.id).flatMap((h) => startOf.get(h.scope_item_id) ?? [])
    const soonest = starts.sort()[0]
    if (!soonest) continue
    const daysLeft = daysBetween(today, soonest)
    if (daysLeft <= CHANGE_ORDER_HOLD_LATE_DAYS) rows.push({ changeOrderId: co.id, projectId: co.project_id, number: co.number, daysLeft })
  }
  return { rows: rows.sort((a, b) => a.daysLeft - b.daysLeft || a.number - b.number || a.changeOrderId.localeCompare(b.changeOrderId)) }
}

/** The held lines whose bars the read asks for: those of change orders that still hold work. */
export function heldLinesToRead(changeOrders: readonly HoldStopCrewChangeOrder[], tables: ChangeOrderHoldTables): string[] {
  const lifted = new Set(tables.lifts.map((l) => l.change_order_id))
  const open = new Set(changeOrders.filter((c) => !lifted.has(c.id)).map((c) => c.id))
  return [...new Set(tables.holds.filter((h) => open.has(h.change_order_id)).map((h) => h.scope_item_id))]
}
