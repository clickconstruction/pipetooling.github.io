/**
 * Documents → **Find by address…** (punch list #456, step 8): the reads. Each list is asked for the rows at the
 * picked address by the ids of the jobs and bids there, forty a request, so nothing is cut by a list's newest rows.
 * Estimates also name an address of their own, so every estimate's address is read, light, and matched by the rule
 * in `addressGather.ts`. Row security decides what the reader sees, as on each list's own pill.
 *
 * Browser io, not pure. Every read throws with its reason.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../supabase'
import { withSupabaseRetry } from '../../utils/errorHandling'
import { idRuns, type AddressScope } from '../addresses/byAddress'
import { everyRow } from '../supabaseEveryRow'
import { estimateIsAtAddress, type GatherBid, type GatherEstimate, type GatherJob } from './addressGather'

const db = supabase as unknown as SupabaseClient

export type AddressGatherRead = { jobs: GatherJob[]; bids: GatherBid[]; estimates: GatherEstimate[] }

const JOB_COLUMNS = 'id, hcp_number, click_number, job_name, job_address, status, updated_at'
const BID_COLUMNS = 'id, bid_number, project_name, address, outcome, bid_date_sent, updated_at'
const ESTIMATE_COLUMNS = 'id, estimate_number, title, status, for_address, job_ledger_id, bid_id, total_cents, updated_at'

/** A table's rows by id, forty ids a request, the requests one after the other. */
async function rowsById<T>(table: string, columns: string, ids: ReadonlyArray<string>, name: string): Promise<T[]> {
  const out: T[] = []
  for (const run of idRuns(ids)) {
    const rows = await withSupabaseRetry<unknown[]>(async () => await db.from(table).select(columns).in('id', run), name)
    out.push(...((rows ?? []) as T[]))
  }
  return out
}

/** Everything gathered so far at an address: its jobs, its bids, and the estimates that name it or are for one of them. */
export async function readAddressGather(scope: AddressScope): Promise<AddressGatherRead> {
  const [jobs, bids, estimates] = await Promise.all([
    rowsById<GatherJob>('jobs_ledger', JOB_COLUMNS, scope.jobIds, 'documents by address: jobs'),
    rowsById<GatherBid>('bids', BID_COLUMNS, scope.bidIds, 'documents by address: bids'),
    everyRow('estimates', ESTIMATE_COLUMNS),
  ])
  return { jobs, bids, estimates: (estimates as unknown as GatherEstimate[]).filter((e) => estimateIsAtAddress(e, scope)) }
}
