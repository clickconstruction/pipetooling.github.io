/**
 * The read behind `changeOrderBilling.ts` (punch list #491, PR 8): the Specific Work lines that remember a change
 * order, each with the bill it is on.
 */
import { supabase } from '../supabase'
import { billingByChangeOrder, type ChangeOrderBilling, type ChangeOrderLineOnJob } from './changeOrderBilling'

type LineRow = {
  id: string
  source_estimate_id: string | null
  invoice_id: string | null
  jobs_ledger_invoices: { id: string; sequence_order: number | null; status: string | null } | null
}

const LINE_COLUMNS = 'id, source_estimate_id, invoice_id, jobs_ledger_invoices!jobs_ledger_fixtures_invoice_id_fkey(id, sequence_order, status)'

/** The rows as the kernel reads them. A line whose bill could not be read still counts as on a bill. */
export function linesOnJobFromRows(rows: ReadonlyArray<LineRow>): ChangeOrderLineOnJob[] {
  const out: ChangeOrderLineOnJob[] = []
  for (const row of rows) {
    if (!row.source_estimate_id) continue
    const bill = row.jobs_ledger_invoices
      ? { id: row.jobs_ledger_invoices.id, sequenceOrder: row.jobs_ledger_invoices.sequence_order, status: row.jobs_ledger_invoices.status }
      : row.invoice_id
        ? { id: row.invoice_id, sequenceOrder: null, status: null }
        : null
    out.push({ id: row.id, estimateId: row.source_estimate_id, bill })
  }
  return out
}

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
    const { data, error } = await supabase.from('jobs_ledger_fixtures').select(LINE_COLUMNS).in('source_estimate_id', ids).limit(1000)
    if (error) return null
    return billingByChangeOrder(linesOnJobFromRows((data ?? []) as unknown as LineRow[]))
  } catch {
    return null
  }
}

/** The ids of the rows that are on a job: the only ones whose lines are worth reading. */
export function changeOrderIdsOnJob(rows: ReadonlyArray<{ id: string; status: string | null; job_ledger_id: string | null }>): string[] {
  return rows.filter((r) => r.status === 'customer_accepted' && r.job_ledger_id).map((r) => r.id)
}
