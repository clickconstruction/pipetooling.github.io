/**
 * The signed estimate a job's agreement starts from (punch list #491, call K1).
 *
 * A job holds one estimate that is not a change order, and any number of change orders. The job's agreement
 * takes its lines and its total from the estimate the job was made from, so a signed change order on the job
 * must not stand in for it. The read takes every signed row that points at the job and `pickJobSourceEstimate`
 * picks: the oldest that is not a change order, else the oldest (a job made from a change order).
 * A read that fails answers null: the agreement then starts from the job's own lines, as it always could.
 */
import { supabase } from '../supabase'
import { pickJobSourceEstimate } from './jobSourceEstimate'

export type JobSignedSourceEstimate = {
  line_items_snapshot: unknown
  total_cents: number
  acceptor_consented_at: string | null
  doc_kind: string | null
  created_at: string | null
  estimate_number: number | null
}

export async function loadJobSignedSourceEstimate(jobId: string): Promise<JobSignedSourceEstimate | null> {
  const { data, error } = await supabase
    .from('estimates')
    .select('line_items_snapshot, total_cents, acceptor_consented_at, doc_kind, created_at, estimate_number')
    .eq('job_ledger_id', jobId)
    .eq('status', 'customer_accepted')
    .order('created_at', { ascending: true })
  if (error) return null
  const rows = (Array.isArray(data) ? data : data ? [data] : []) as unknown as JobSignedSourceEstimate[]
  return pickJobSourceEstimate(rows)
}
