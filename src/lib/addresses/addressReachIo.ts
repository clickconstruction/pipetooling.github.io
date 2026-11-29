/**
 * The read behind a lone job's **Ask every outside company on this site** (punch list #439): every job and bid at
 * the job's address. An address is free text, so the place is found by its cleaned key, in the browser, from one read
 * of each table under the caller's own row policies. The answers kept in **Addresses that look alike** are a help:
 * without them the address's own spelling still reads. Nothing here writes.
 *
 * It is asked only when the press is pressed, never when the tab opens.
 */
import { everyRow } from '../supabaseEveryRow'
import { addressReach, type ReachBidRow, type ReachJobRow } from './addressReach'
import type { PlaceAnswer } from './lookAlikes'
import { readAnswers } from './placeAnswersIo'
import type { SiteReach } from './siteCompaniesIo'

const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : typeof v === 'number' ? String(v) : null)

/** The jobs and bids at the address. Throws with the reason, so a failed read is never mistaken for an empty site. */
export async function readAddressReach(address: string): Promise<SiteReach> {
  const [jobs, bids, answers] = await Promise.all([
    everyRow('jobs_ledger', 'id, job_address, hcp_number, click_number, gc_customer_id'),
    everyRow('bids', 'id, address'),
    readAnswers().catch(() => [] as PlaceAnswer[]),
  ])
  const jobRows: ReachJobRow[] = []
  for (const j of jobs) {
    if (typeof j.id !== 'string') continue
    jobRows.push({ id: j.id, address: text(j.job_address), number: text(j.hcp_number) ?? text(j.click_number), gcCustomerId: text(j.gc_customer_id) })
  }
  const bidRows: ReachBidRow[] = []
  for (const b of bids) {
    if (typeof b.id !== 'string') continue
    bidRows.push({ id: b.id, address: text(b.address) })
  }
  return addressReach(address, jobRows, bidRows, answers)
}
