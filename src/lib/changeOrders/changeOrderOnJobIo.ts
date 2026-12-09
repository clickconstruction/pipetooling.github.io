import { supabase } from '../supabase'
import { withSupabaseRetry } from '../../utils/errorHandling'
import { escapeLike } from '../../utils/unifiedJobBidSearch'
import type { Json } from '../../types/database'
import { putOnJobPayload } from './changeOrderOnJob'
import { PUT_ON_BID_LIST, PUT_ON_BID_READ_WITH_NUMBER, putOnBidAsk, putOnBidRows } from './putOnBidSearch'
import type { LedgerPrefixMap } from '../ledgerDisplayPrefixes'
import type { ContractStripJob } from './changeOrderContractStrip'
import type { JobTold } from '../jobChanges/tellJob'
import { tellJobOfChange } from '../jobChanges/tellJobIo'

const JOB_COLUMNS = 'id, hcp_number, click_number, job_name, service_type_id, development_id'

/** The jobs made from a bid, oldest first. A person whose role may not read jobs gets none. */
export async function loadBidJobs(bidId: string): Promise<ContractStripJob[]> {
  const { data } = await supabase.from('jobs_ledger').select(JOB_COLUMNS).eq('bid_id', bidId).order('created_at', { ascending: true }).limit(5)
  return (data ?? []) as unknown as ContractStripJob[]
}

/**
 * Put a signed change order on a job (punch list #491, PR 3): its lines join the job's Specific Work and its
 * net moves the job price, through the same database function the Apply to job window calls. Then the job's people
 * are told (punch list #494): a change order names no job when the customer signs, so this is the first instant the
 * app knows whose work changed. Answers who was told, or null when the tell did not answer: the paper is on the job
 * either way.
 */
export async function putChangeOrderOnJob(input: { estimate: { id: string; line_items_snapshot?: unknown; total_cents: number | null }; jobId: string }): Promise<JobTold | null> {
  const { fixtures } = putOnJobPayload(input.estimate)
  const jobId = await withSupabaseRetry(
    async () => await supabase.rpc('apply_estimate_to_job', { p_estimate_id: input.estimate.id, p_job_ledger_id: input.jobId, p_fixtures: fixtures as unknown as Json }),
    'put the change order on the job',
  )
  if (!jobId) throw new Error('The job did not take the change order.')
  return tellJobOfChange(supabase, { kind: 'change_order_signed', id: input.estimate.id })
}

/** A bid as the *Put it on a bid* search lists it. */
export type BidPick = { id: string; bid_number: string | null; project_name: string | null; service_type_id: string | null; address: string | null }

/**
 * Bids whose number or name holds the words typed, the newest first. A number typed as it is printed (`BP651`,
 * finding 1072) is also asked for bare, and `putOnBidRows` keeps the rows that carry the prefix typed.
 */
export async function searchBidsToPutOn(query: string, prefixes: LedgerPrefixMap = {}): Promise<BidPick[]> {
  const ask = putOnBidAsk(query, prefixes)
  if (!ask) return []
  const like = `%${escapeLike(ask.words)}%`
  const asked = [`project_name.ilike.${like}`, `bid_number.ilike.${like}`]
  if (ask.number) asked.push(`bid_number.ilike.%${escapeLike(ask.number)}%`)
  const rows = await withSupabaseRetry(
    async () =>
      await supabase
        .from('bids')
        .select('id, bid_number, project_name, service_type_id, address')
        .or(asked.join(','))
        .order('created_at', { ascending: false })
        .limit(ask.number ? PUT_ON_BID_READ_WITH_NUMBER : PUT_ON_BID_LIST),
    'search the bids',
  )
  const found = (rows ?? []) as unknown as BidPick[]
  return ask.number ? putOnBidRows(found, ask, prefixes) : found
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
