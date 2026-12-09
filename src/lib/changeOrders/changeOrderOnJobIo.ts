import { supabase } from '../supabase'
import { withSupabaseRetry } from '../../utils/errorHandling'
import { escapeLike } from '../../utils/unifiedJobBidSearch'
import type { Json } from '../../types/database'
import { putOnJobPayload } from './changeOrderOnJob'
import type { ContractStripJob } from './changeOrderContractStrip'

const JOB_COLUMNS = 'id, hcp_number, click_number, job_name, service_type_id, development_id'

/** The jobs made from a bid, oldest first. A person whose role may not read jobs gets none. */
export async function loadBidJobs(bidId: string): Promise<ContractStripJob[]> {
  const { data } = await supabase.from('jobs_ledger').select(JOB_COLUMNS).eq('bid_id', bidId).order('created_at', { ascending: true }).limit(5)
  return (data ?? []) as unknown as ContractStripJob[]
}

/**
 * Put a signed change order on a job (punch list #491, PR 3): its lines join the job's Specific Work and its
 * net moves the job price, through the same database function the Apply to job window calls.
 */
export async function putChangeOrderOnJob(input: { estimate: { id: string; line_items_snapshot?: unknown; total_cents: number | null }; jobId: string }): Promise<void> {
  const { fixtures } = putOnJobPayload(input.estimate)
  const jobId = await withSupabaseRetry(
    async () => await supabase.rpc('apply_estimate_to_job', { p_estimate_id: input.estimate.id, p_job_ledger_id: input.jobId, p_fixtures: fixtures as unknown as Json }),
    'put the change order on the job',
  )
  if (!jobId) throw new Error('The job did not take the change order.')
}

/** A bid as the *Put it on a bid* search lists it. */
export type BidPick = { id: string; bid_number: string | null; project_name: string | null; service_type_id: string | null; address: string | null }

/** Bids whose number or name holds the words typed, the newest first. */
export async function searchBidsToPutOn(query: string): Promise<BidPick[]> {
  const q = query.trim()
  if (q.length < 2) return []
  const like = `%${escapeLike(q)}%`
  const rows = await withSupabaseRetry(
    async () =>
      await supabase
        .from('bids')
        .select('id, bid_number, project_name, service_type_id, address')
        .or(`project_name.ilike.${like},bid_number.ilike.${like}`)
        .order('created_at', { ascending: false })
        .limit(8),
    'search the bids',
  )
  return (rows ?? []) as unknown as BidPick[]
}

/**
 * Put a change order on a bid: it joins the bid's list and takes its number on the contract. The database
 * changes a draft or a signed one alone, so a write that touches no row is said, not swallowed.
 */
export async function putChangeOrderOnBid(input: { estimateId: string; bidId: string }): Promise<void> {
  const rows = await withSupabaseRetry(
    async () => await supabase.from('estimates').update({ bid_id: input.bidId }).eq('id', input.estimateId).is('bid_id', null).select('id'),
    'put the change order on the bid',
  )
  if (!rows || (rows as unknown[]).length === 0) throw new Error('The change order did not take the bid. It may already name one, or your role may not change it.')
}
