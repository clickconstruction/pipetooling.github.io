import { supabase } from '../supabase'
import { withSupabaseRetry } from '../../utils/errorHandling'
import { EMPTY_LIEN_WAIVERS_ON_RECORD, LIEN_WAIVER_ON_RECORD_COLS, lienWaiverBillLabels, lienWaiversOnRecordByJob, type LienWaiversOnRecordRead } from './lienWaiversOnRecord'

/**
 * The waivers and releases kept on these jobs, for the Lien desk's Affidavits pane (v2.9737, punch list #513, piece
 * 2a): the live rows past a draft, then the place of each bill a paper names. Two reads, and the second only when a
 * paper names a bill. Throws when a read fails; the desk keeps standing without the lines.
 */
export async function readLienWaiversOnRecord(jobIds: readonly string[]): Promise<LienWaiversOnRecordRead> {
  if (jobIds.length === 0) return EMPTY_LIEN_WAIVERS_ON_RECORD
  const rows = await withSupabaseRetry(
    () => supabase.from('job_lien_releases').select(LIEN_WAIVER_ON_RECORD_COLS).in('job_id', jobIds).is('voided_at', null).neq('status', 'draft'),
    'lien desk: waivers on record',
  )
  const byJob = lienWaiversOnRecordByJob((rows ?? []) as unknown[])
  const billIds = [...new Set(Object.values(byJob).flatMap((list) => list.flatMap((w) => w.invoiceIds)))]
  if (billIds.length === 0) return { byJob, billLabels: {} }
  const bills = await withSupabaseRetry(() => supabase.from('jobs_ledger_invoices').select('id, sequence_order').in('id', billIds), 'lien desk: bills a waiver names')
  return { byJob, billLabels: lienWaiverBillLabels((bills ?? []) as unknown[]) }
}
