/**
 * The jobs and bids at one address (punch list #439): the reach of a site that is an address, for **Ask every outside
 * company on this site** on a lone job's Documents tab. A development's page already holds its jobs and bids. A lone
 * job's site is its address, and every job and bid written at that place is on the site, whatever spelling it uses:
 * the cleaned key, and every key the answers kept in **Addresses that look alike** make the same place.
 *
 * Pure: no React, no supabase. The read is `addressReachIo.ts`.
 */
import { normalizeAddressKey } from '../developments/notInIt'
import type { PlaceAnswer } from './lookAlikes'
import { siteKeysOfAddress } from './paperSite'
import type { SiteReach } from './siteCompaniesIo'

/** A job as the reach reads it. */
export type ReachJobRow = { id: string; address: string | null; number: string | null; gcCustomerId: string | null }

/** A bid as the reach reads it. */
export type ReachBidRow = { id: string; address: string | null }

/** The most jobs, and the most bids, one site's reach carries, so the reads behind it stay a handful of requests. */
export const ADDRESS_REACH_MAX = 200

/**
 * The reach of the site at `address`: each job and bid whose own address is that place. An address with no key
 * reaches nothing, and so does one nothing is written at.
 */
export function addressReach(address: string | null | undefined, jobs: ReadonlyArray<ReachJobRow>, bids: ReadonlyArray<ReachBidRow>, answers: ReadonlyArray<PlaceAnswer> = []): SiteReach {
  const keys = siteKeysOfAddress(address, answers)
  if (keys.size === 0) return { jobs: [], bidIds: [] }
  const here = (written: string | null): boolean => {
    const key = normalizeAddressKey(written ?? '')
    return key !== '' && keys.has(key)
  }
  return {
    jobs: jobs
      .filter((j) => here(j.address))
      .slice(0, ADDRESS_REACH_MAX)
      .map((j) => ({ id: j.id, number: j.number, gcCustomerId: j.gcCustomerId })),
    bidIds: bids
      .filter((b) => here(b.address))
      .slice(0, ADDRESS_REACH_MAX)
      .map((b) => b.id),
  }
}
