/**
 * The *This contract* strip on a change order's page (punch list #491, PR 2).
 *
 * A change order's page in Estimates named a customer and nothing else. This kernel answers what the strip
 * under the title draws: the doors to the bid, the job and the site, this change order's place among the
 * others on the contract, and the chips that open them.
 *
 * Pure. The rows come from `changeOrderContractStripIo.ts` and the list from `contractChangeOrders`.
 */
import { effectiveJobLedgerNumber, resolveBidLedgerPrefix, resolveJobLedgerPrefix, type LedgerPrefixMap } from '../ledgerDisplayPrefixes'
import type { ChangeOrderStepTone, ContractChangeOrderLine, ContractChangeOrders, ContractChangeOrderSum } from './contractChangeOrders'

/** The bid a change order is written on, as the strip reads it. */
export type ContractStripBid = {
  id: string
  bid_number: string | null
  project_name: string | null
  service_type_id: string | null
  agreed_value: number | string | null
  bid_value: number | string | null
  development_id: string | null
  address: string | null
  /** The trade's name, which picks the Google Doc template. */
  service_type_name: string | null
}

export type ContractStripJob = {
  id: string
  hcp_number: string | null
  click_number: string | null
  job_name: string | null
  service_type_id: string | null
  development_id: string | null
}

export type ContractStripSite = { id: string; name: string | null }

export type ContractDoor = {
  kind: 'bid' | 'job' | 'site'
  /** The word before the door: Bid, Job, Site. */
  label: string
  /** The door's own words: the number and the name. */
  words: string
  href: string
}

/** A bid's door words: its number with the trade's prefix, then its name. */
export function bidDoorWords(bid: Pick<ContractStripBid, 'bid_number' | 'project_name' | 'service_type_id'>, prefixes: LedgerPrefixMap): string {
  const number = (bid.bid_number ?? '').trim()
  const name = (bid.project_name ?? '').trim()
  const numbered = number ? `${resolveBidLedgerPrefix(bid.service_type_id, prefixes)}${number}` : ''
  return [numbered, name].filter(Boolean).join(' ') || 'Open the bid'
}

/** A job's door words: its number with the trade's prefix, or its name when it has no number. */
export function jobDoorWords(job: Pick<ContractStripJob, 'hcp_number' | 'click_number' | 'job_name' | 'service_type_id'>, prefixes: LedgerPrefixMap): string {
  const number = effectiveJobLedgerNumber(job.hcp_number, job.click_number)
  if (number) return `${resolveJobLedgerPrefix(job.service_type_id, prefixes)}${number}`
  return (job.job_name ?? '').trim() || 'Open the job'
}

/** The address of a bid's Change Order tab, where the list of its change orders is. */
export function bidChangeOrderHref(bidId: string): string {
  return `/bids?tab=change-order&bidId=${encodeURIComponent(bidId)}`
}

/**
 * The address that opens the bid's own window on the Bid Board, where its bid value is kept. The board reads
 * `bidId` alone as a scroll to the bid's row. `openBidEdit=1` beside it opens the window (finding 1082), and
 * the page render test holds this word to `OPEN_BID_EDIT_QUERY`, which a kernel may not import.
 */
export function bidWindowHref(bidId: string): string {
  return `/bids?tab=bid-board&bidId=${encodeURIComponent(bidId)}&openBidEdit=1`
}

/** The quiet line under the sum, and the door beside it. */
export type ContractNoPrice = { words: string; door: { words: string; href: string } }

/**
 * Why *Contract* and *Now* are blank (finding 1076): the bid keeps no agreed price and no bid value, so there
 * is no price to add its change orders to. The sum stays blank, since a contract nobody priced has no sum to
 * show, and this line says why, with the door to the bid. Null when the bid has a price or no bid was read.
 */
export function contractNoPrice(bid: Pick<ContractStripBid, 'id'> | null, sum: Pick<ContractChangeOrderSum, 'originalCents'> | null): ContractNoPrice | null {
  if (!bid || !sum || sum.originalCents !== null) return null
  return { words: 'The bid has no bid value yet.', door: { words: 'Open the bid', href: bidWindowHref(bid.id) } }
}

const JOB_DOORS_MAX = 3

/**
 * The doors, in the order a contract reads: the bid, the job, the site.
 * `jobs` holds the job the change order is on first, then the jobs made from the bid.
 */
export function contractDoors(input: { bid: ContractStripBid | null; jobs: ReadonlyArray<ContractStripJob>; site: ContractStripSite | null; prefixes: LedgerPrefixMap }): ContractDoor[] {
  const doors: ContractDoor[] = []
  if (input.bid) doors.push({ kind: 'bid', label: 'Bid', words: bidDoorWords(input.bid, input.prefixes), href: bidChangeOrderHref(input.bid.id) })
  const seen = new Set<string>()
  for (const job of input.jobs) {
    if (seen.has(job.id) || seen.size >= JOB_DOORS_MAX) continue
    seen.add(job.id)
    doors.push({ kind: 'job', label: 'Job', words: jobDoorWords(job, input.prefixes), href: `/jobs?edit=${encodeURIComponent(job.id)}` })
  }
  if (input.site) doors.push({ kind: 'site', label: 'Site', words: (input.site.name ?? '').trim() || 'Open the site', href: `/developments/${encodeURIComponent(input.site.id)}` })
  return doors
}

/** The site a contract sits on: the job's when the change order is on a job, the bid's otherwise. */
export function contractSiteId(bid: Pick<ContractStripBid, 'development_id'> | null, jobs: ReadonlyArray<Pick<ContractStripJob, 'development_id'>>): string | null {
  for (const job of jobs) {
    if (job.development_id) return job.development_id
  }
  return bid?.development_id ?? null
}

export type SiblingChip = {
  key: string
  /** "CO 2 · Declined", or "CO 3 · this one" on the page's own. */
  label: string
  here: boolean
  tone: ChangeOrderStepTone
  /** The sibling's page, or null on the page's own chip. */
  href: string | null
}

/** The tone a row's state word wears: the step it stands on, or done. */
export function changeOrderLineTone(line: Pick<ContractChangeOrderLine, 'path'>): ChangeOrderStepTone {
  return line.path.find((t) => t === 'ours' || t === 'theirs' || t === 'dead') ?? 'done'
}

/** One chip for each saved change order on the contract, in the order they were written. */
export function siblingChips(list: Pick<ContractChangeOrders, 'lines'>, hereId: string): SiblingChip[] {
  return list.lines
    .filter((l) => l.row !== null)
    .map((l) => {
      const here = l.row!.id === hereId
      return {
        key: l.key,
        label: `CO ${l.number} · ${here ? 'this one' : l.stateWord}`,
        here,
        tone: changeOrderLineTone(l),
        href: here ? null : `/estimates/${l.row!.estimate_number}`,
      }
    })
}

/** This change order's line on the contract, or null when the contract's rows do not hold it. */
export function lineOnContract(list: Pick<ContractChangeOrders, 'lines'>, hereId: string): ContractChangeOrderLine | null {
  return list.lines.find((l) => l.row?.id === hereId) ?? null
}
