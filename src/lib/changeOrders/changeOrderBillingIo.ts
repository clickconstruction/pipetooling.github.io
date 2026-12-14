/**
 * The read behind `changeOrderBilling.ts` (punch list #491, PR 8): the Specific Work lines that remember a change
 * order, each with the bill it is on. What it asks for and what its rows mean are the kernel's, which the dev seat
 * reads too.
 */
import { chunkIds } from '../supabasePaging'
import { readChangeOrderPages } from './changeOrderPages'
import { supabase } from '../supabase'
import { billingFromLineRows, CHANGE_ORDER_LINE_COLUMNS, CHANGE_ORDER_LINE_KEY, CHANGE_ORDER_LINE_TABLE, type ChangeOrderBilling } from './changeOrderBilling'

export { changeOrderIdsOnJob, linesOnJobFromRows } from './changeOrderBilling'

/**
 * Where each change order's money stands, by its id. Give it the change orders that are on a job. A change
 * order with no line that remembers it is left out, and the kernel reads it as unknown.
 *
 * Answers null when the lines could not be read. The list then says nothing about a bill, as it did before the
 * lines remembered: a row's bill is a second fact, and losing it must not take the list down with it.
 */
export async function loadChangeOrderBilling(estimateIds: ReadonlyArray<string>): Promise<Record<string, ChangeOrderBilling> | null> {
  const ids = [...new Set(estimateIds.filter(Boolean))]
  if (ids.length === 0) return {}
  try {
    const billing: Record<string, ChangeOrderBilling> = {}
    for (const chunk of chunkIds(ids)) {
      const rows = await readChangeOrderPages(
        () => supabase.from(CHANGE_ORDER_LINE_TABLE).select(CHANGE_ORDER_LINE_COLUMNS, { count: 'exact' }).in(CHANGE_ORDER_LINE_KEY, chunk).order('id'),
        'load change order billing lines',
      )
      // A change order belongs to exactly one chunk, and all its pages are now in hand.
      Object.assign(billing, billingFromLineRows(rows))
    }
    return billing
  } catch {
    return null
  }
}
