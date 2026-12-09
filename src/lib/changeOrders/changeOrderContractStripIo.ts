import { supabase } from '../supabase'
import { loadBidChangeOrders } from '../bidDocuments/changeOrderContractIo'
import { loadBidJobs } from './changeOrderOnJobIo'
import type { ChangeOrderBilling } from './changeOrderBilling'
import { changeOrderIdsOnJob, loadChangeOrderBilling } from './changeOrderBillingIo'
import type { ContractChangeOrderRow } from './contractChangeOrders'
import { contractSiteId, type ContractStripBid, type ContractStripJob, type ContractStripSite } from './changeOrderContractStrip'

/** What the *This contract* strip reads for one change order. */
export type ChangeOrderContractRead = {
  /** The bid the change order is written on, or null when it names none or this person may not read it. */
  bid: ContractStripBid | null
  /** The job the change order is on first, then the jobs made from the bid. */
  jobs: ContractStripJob[]
  /** The jobs made from the bid alone: with exactly one, a signed change order goes on it in one press. */
  bidJobs: ContractStripJob[]
  site: ContractStripSite | null
  /** Every change order on the bid. Empty when the change order names no bid. */
  rows: ContractChangeOrderRow[]
  /** Where each change order on a job stands with its bill, by its id, or null when the lines were not read. */
  billing: Record<string, ChangeOrderBilling> | null
}

const BID_COLUMNS = 'id, bid_number, project_name, service_type_id, agreed_value, bid_value, development_id, address, service_types(name)'
const JOB_COLUMNS = 'id, hcp_number, click_number, job_name, service_type_id, development_id'

type BidRead = Omit<ContractStripBid, 'service_type_name'> & { service_types: { name: string | null } | null }

/**
 * The contract a change order sits on (punch list #491, PR 2): its bid, the job it is on and the jobs made
 * from the bid, the site, and every change order on the bid.
 *
 * The change orders are the read that must not fail quietly, so it throws. The bid, the jobs and the site are
 * doors: a person whose role may not read one gets the strip without that door.
 */
export async function loadChangeOrderContract(input: { estimateId?: string | null; bidId: string | null; jobLedgerId: string | null }): Promise<ChangeOrderContractRead> {
  const { bidId, jobLedgerId } = input
  const [rows, bidRead, ownJobRead, bidJobs] = await Promise.all([
    bidId ? loadBidChangeOrders(bidId) : Promise.resolve([] as ContractChangeOrderRow[]),
    bidId ? supabase.from('bids').select(BID_COLUMNS).eq('id', bidId).maybeSingle() : Promise.resolve({ data: null }),
    jobLedgerId ? supabase.from('jobs_ledger').select(JOB_COLUMNS).eq('id', jobLedgerId).maybeSingle() : Promise.resolve({ data: null }),
    bidId ? loadBidJobs(bidId) : Promise.resolve([] as ContractStripJob[]),
  ])
  const bidRow = (bidRead.data ?? null) as unknown as BidRead | null
  const bid: ContractStripBid | null = bidRow ? (({ service_types, ...rest }) => ({ ...rest, service_type_name: service_types?.name ?? null }))(bidRow) : null
  const jobs: ContractStripJob[] = []
  const ownJob = (ownJobRead.data ?? null) as unknown as ContractStripJob | null
  if (ownJob) jobs.push(ownJob)
  for (const job of bidJobs) {
    if (!jobs.some((j) => j.id === job.id)) jobs.push(job)
  }
  const siteId = contractSiteId(bid, jobs)
  let site: ContractStripSite | null = null
  if (siteId) {
    const { data } = await supabase.from('developments').select('id, name').eq('id', siteId).maybeSingle()
    site = (data ?? null) as ContractStripSite | null
  }
  // The lines each change order put on its job, with their bills. This page's own change order is asked for by
  // name, since one that names no bid is in no list.
  const onJob = changeOrderIdsOnJob(rows)
  if (input.estimateId && jobLedgerId && !onJob.includes(input.estimateId)) onJob.push(input.estimateId)
  const billing = await loadChangeOrderBilling(onJob)
  return { bid, jobs, bidJobs, site, rows, billing }
}
