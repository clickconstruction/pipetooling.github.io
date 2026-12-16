/**
 * Write it again (punch list #491): a change order the customer declined goes back into the Bids form so the
 * office can price it again. The words carry over: what changes, why, and the schedule. The cost does not,
 * because a declined price is the thing to write again.
 */
import type { ChangeOrderFormData } from '../bidDocuments/changeOrder'
import { parseEstimateChangeOrderFields } from '../estimateChangeOrder'
import { scheduleDaysFromText } from './contractChangeOrders'

const FACT_LINE = /^(Change in contract time|Revised completion date): .*$/

/** The schedule narrative without the fact lines the bridge wrote above it. */
export function scheduleNarrativeFromText(text: string): string {
  return text
    .split('\n')
    .filter((line) => !FACT_LINE.test(line.trim()))
    .join('\n')
    .trim()
}

/** The Bids form filled from a saved change order's words, on a blank form. */
export function formFromSavedChangeOrder(row: { change_order_fields: unknown }, blank: ChangeOrderFormData): ChangeOrderFormData {
  const fields = parseEstimateChangeOrderFields(row.change_order_fields)
  const days = scheduleDaysFromText(fields.impact_on_schedule)
  return {
    ...blank,
    detailedDescriptionOfChange: fields.description_of_change,
    reasonForChange: fields.reason_for_change,
    impactOnSchedule: scheduleNarrativeFromText(fields.impact_on_schedule),
    scheduleDays: days === null ? '' : String(days),
  }
}
