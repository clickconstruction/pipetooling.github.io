import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../supabase'
import type { BidSearchResult, JobSearchResult } from '../../utils/unifiedJobBidSearch'
import { CHANGE_ORDER_SEARCH_LIMIT, NO_CHANGE_ORDER_HITS, type ChangeOrderQuery, type ChangeOrderSearchRead, type ChangeOrderSearchRow } from './changeOrderSearch'

export const CHANGE_ORDER_SEARCH_COLUMNS = 'id, estimate_number, title, status, job_ledger_id, bid_id, contract_job_id, change_order_fields, customer:customers(name)'

/** The most jobs and bids whose change orders one search lists. */
const CONTRACTS_MAX = 20

/** The bids read's arguments, from `buildClockBidsSearchParams` over the words after *CO*. */
export type ChangeOrderBidsArgs = { p_search_text: string; p_service_type_id?: string; p_service_type_ids?: string[] }

/**
 * The change orders a *CO* search asks for (punch list #491, PR 9). Three reads go at once: the change order of
 * that number, and the jobs and the bids the words find, through the box's own two searches. A fourth lists the
 * change orders on those jobs (`contract_job_id`) and bids (`bid_id`), and never leaves when the words found
 * neither. Every read runs as the reader, under the row policies `estimates` already has.
 * It throws when the change orders themselves cannot be read. A job or a bid search that fails leaves the rest.
 */
export async function searchChangeOrders(query: ChangeOrderQuery, bidsArgs: ChangeOrderBidsArgs): Promise<ChangeOrderSearchRead> {
  // `contract_job_id` (PR 7 of the train) is not in the generated types yet: one untyped read.
  const db = supabase as unknown as SupabaseClient
  const orders = () => db.from('estimates').select(CHANGE_ORDER_SEARCH_COLUMNS).eq('doc_kind', 'change_order')
  const [byNumber, jobsRes, bidsRes] = await Promise.all([
    query.number === null ? Promise.resolve({ data: [], error: null }) : orders().eq('estimate_number', query.number).limit(1),
    supabase.rpc('search_jobs_ledger', { search_text: query.text, include_billing_only: true }),
    supabase.rpc('search_bids_for_clock', bidsArgs),
  ])
  if (byNumber.error) throw byNumber.error
  const jobs = ((jobsRes.data ?? []) as JobSearchResult[]).slice(0, CONTRACTS_MAX)
  const bids = ((bidsRes.data ?? []) as BidSearchResult[]).slice(0, CONTRACTS_MAX)
  const own = (byNumber.data ?? []) as unknown as ChangeOrderSearchRow[]
  if (jobs.length === 0 && bids.length === 0) return own.length === 0 ? NO_CHANGE_ORDER_HITS : { rows: own, jobs, bids }

  // Ids the two searches handed back, so nothing typed reaches the filter.
  const ins = [
    jobs.length > 0 ? `contract_job_id.in.(${jobs.map((j) => j.id).join(',')})` : null,
    bids.length > 0 ? `bid_id.in.(${bids.map((b) => b.id).join(',')})` : null,
  ].filter(Boolean)
  const onContracts = await orders().or(ins.join(',')).order('estimate_number', { ascending: false }).limit(CHANGE_ORDER_SEARCH_LIMIT)
  if (onContracts.error) throw onContracts.error
  return { rows: [...own, ...((onContracts.data ?? []) as unknown as ChangeOrderSearchRow[])], jobs, bids }
}
