/**
 * The customer's portal, a change order to sign (punch list #507, PR 3a): the work it holds until they sign, as one
 * day on the change order. A sent change order that holds lines the office has not let start says so, with the planned
 * start of its soonest held bar that has no real finish day, when that day is today or later.
 *
 * Its own file, laid on the jobs after `loadGcPortalJobs` as the schedule is (`gcCustomerSchedule.ts`), so
 * `gcPortal.ts` does not change and the ten functions that share it do not redeploy. `customer-portal` alone reads it.
 * Only the day leaves: no line, no trade, no other change order.
 */

// deno-lint-ignore no-explicit-any
type Admin = any

/** What a change order that holds work tells the customer. A null day: not on the schedule, or its day has passed. */
export type ChangeOrderWaits = { plannedOn: string | null }

export type ChangeOrderWaitRows = {
  holds: { change_order_id: string; scope_item_id: string }[]
  lifts: { change_order_id: string }[]
  bars: { scope_item_id: string | null; start: string; actual_finish: string | null }[]
}

/** Nothing when it holds no work or the office let it start, else the day. */
export function changeOrderWaits(rows: ChangeOrderWaitRows, changeOrderId: string, today: string): ChangeOrderWaits | null {
  if (rows.lifts.some((l) => l.change_order_id === changeOrderId)) return null
  const lines = new Set(rows.holds.filter((h) => h.change_order_id === changeOrderId).map((h) => h.scope_item_id))
  if (lines.size === 0) return null
  const soonest = rows.bars
    .filter((b) => b.scope_item_id !== null && lines.has(b.scope_item_id) && !b.actual_finish)
    .map((b) => b.start)
    .sort()[0]
  return { plannedOn: soonest && soonest >= today ? soonest : null }
}

/** Each job's change orders with `waits` laid on the ones that hold work. The jobs are changed in place, as the schedule is. */
export function layChangeOrderWaits<J extends { changeOrders: { id: string; waits?: ChangeOrderWaits }[] }>(jobs: J[], rows: ChangeOrderWaitRows, today: string): J[] {
  for (const job of jobs) {
    for (const co of job.changeOrders) {
      const waits = changeOrderWaits(rows, co.id, today)
      if (waits) co.waits = waits
    }
  }
  return jobs
}

/** The three reads, and none when no change order is out for signature. */
export async function loadChangeOrderWaitRows(admin: Admin, changeOrderIds: string[]): Promise<ChangeOrderWaitRows> {
  if (changeOrderIds.length === 0) return { holds: [], lifts: [], bars: [] }
  const [held, lifted] = await Promise.all([
    admin.from('gc_change_order_holds').select('change_order_id, scope_item_id').in('change_order_id', changeOrderIds),
    admin.from('gc_change_order_hold_lifts').select('change_order_id').in('change_order_id', changeOrderIds),
  ])
  if (held.error) throw held.error
  if (lifted.error) throw lifted.error
  const holds = (held.data ?? []) as ChangeOrderWaitRows['holds']
  const lineIds = [...new Set(holds.map((h) => h.scope_item_id))]
  if (lineIds.length === 0) return { holds, lifts: (lifted.data ?? []) as ChangeOrderWaitRows['lifts'], bars: [] }
  const bars = await admin.from('gc_schedule_activities').select('scope_item_id, start, actual_finish').in('scope_item_id', lineIds)
  if (bars.error) throw bars.error
  return { holds, lifts: (lifted.data ?? []) as ChangeOrderWaitRows['lifts'], bars: (bars.data ?? []) as ChangeOrderWaitRows['bars'] }
}
