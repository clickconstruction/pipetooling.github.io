/**
 * Documents → **Find by address…** (punch list #456, step 8): what one pick of an address gathers. A job happens at
 * an address, so the address is the surest way back to its papers. The pick is an address the company has on file.
 * Its scope is every spelling that is the same place, with the jobs and bids there (`addresses/byAddress.ts`), and
 * each list is asked for its rows by those, never cut by a list's newest rows.
 *
 * This file says what is at the address and how a line reads. Gathered so far: the jobs, the bids and the estimates.
 * An estimate is at the address when it names it, or is for a job or a bid there.
 *
 * Pure: no React, no supabase. The reads are `addressGatherIo.ts`.
 */
import { pluralNoun } from '../batchWords'
import { normalizeAddressKey } from '../developments/notInIt'
import type { AddressScope } from '../addresses/byAddress'
import { val } from '../valuesInPlace'

/** A job, a bid and an estimate as the gather reads them. */
export type GatherJob = { id: string; hcp_number: string | null; click_number: string | null; job_name: string | null; job_address: string | null; status: string | null; updated_at: string | null }
export type GatherBid = { id: string; bid_number: string | number | null; project_name: string | null; address: string | null; outcome: string | null; bid_date_sent: string | null; updated_at: string | null }
export type GatherEstimate = { id: string; estimate_number: string | number | null; title: string | null; status: string | null; for_address: string | null; job_ledger_id: string | null; bid_id: string | null; total_cents: number | null; updated_at: string | null }

export type GatherKind = 'job' | 'bid' | 'estimate'

/** One gathered line: what it is, the page it opens, and the facts its row draws. */
export type GatherLine = {
  id: string
  kind: GatherKind
  /** `J1340 · ZZ Test barn`, `B214 · ZZ Test addition`, `Estimate 88 · ZZ Test repipe`. */
  title: string
  /** The page a press on the title opens. */
  to: string
  /** The address as this row writes it, when that is not how the heading writes it. '' when it is the same. */
  writtenAs: string
  /** What the row's chip is worked out from. */
  state: { kind: 'job'; status: string | null } | { kind: 'bid'; outcome: string | null; dateSent: string | null } | { kind: 'estimate'; status: string | null }
  /** The estimate's total, in cents. Null on a job and a bid, and on an estimate with none. */
  totalCents: number | null
  /** When the row last changed, as the database wrote it. */
  at: string | null
}

export type GatherSection = { kind: GatherKind; title: string; lines: GatherLine[] }

export const FIND_BY_ADDRESS_WORDS = {
  find: 'Find by address…',
  title: 'Find by address',
  lead: 'Pick an address. Everything filed at that place is listed under it.',
  every: 'Every address',
  everyHint: 'The lists as they were.',
  clear: 'Every address',
  reading: 'Reading what is filed at this address…',
  failed: 'Couldn’t read what is filed at this address',
  /** What the gather does not hold yet, so nobody reads it as every paper there. */
  notYet: 'Agreements, supply invoices, photos and painted maps are still on their own lists.',
} as const

const SECTION_TITLE: Record<GatherKind, string> = { job: 'Jobs', bid: 'Bids', estimate: 'Estimates' }
const SECTION_NOUN: Record<GatherKind, string> = { job: 'job', bid: 'bid', estimate: 'estimate' }
const ORDER: readonly GatherKind[] = ['job', 'bid', 'estimate']

const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '')
const oneSpace = (s: string | null | undefined): string => (s ?? '').trim().replace(/\s+/g, ' ')

/** True when an estimate is at the address: it names one of the place's spellings, or is for a job or a bid there. */
export function estimateIsAtAddress(estimate: Pick<GatherEstimate, 'for_address' | 'job_ledger_id' | 'bid_id'>, scope: Pick<AddressScope, 'keys' | 'jobIds' | 'bidIds'>): boolean {
  if (estimate.job_ledger_id && scope.jobIds.includes(estimate.job_ledger_id)) return true
  if (estimate.bid_id && scope.bidIds.includes(estimate.bid_id)) return true
  const key = normalizeAddressKey(estimate.for_address)
  return key !== '' && scope.keys.includes(key)
}

/** The address a row writes, when it is not the heading's own spelling. A row with no address of its own says nothing. */
function writtenAs(address: string | null | undefined, heading: string): string {
  const mine = oneSpace(address)
  return mine && mine !== oneSpace(heading) ? mine : ''
}

const newestFirst = (a: GatherLine, b: GatherLine): number => (b.at ?? '').localeCompare(a.at ?? '') || a.title.localeCompare(b.title, 'en', { numeric: true })

function jobLine(job: GatherJob, heading: string): GatherLine {
  const number = text(job.hcp_number) || text(job.click_number)
  const name = text(job.job_name) || '—'
  return { id: job.id, kind: 'job', title: number ? `J${number} · ${name}` : name, to: `/jobs?edit=${job.id}`, writtenAs: writtenAs(job.job_address, heading), state: { kind: 'job', status: job.status }, totalCents: null, at: job.updated_at }
}

function bidLine(bid: GatherBid, heading: string): GatherLine {
  const number = text(bid.bid_number)
  const name = text(bid.project_name) || 'Untitled'
  return { id: bid.id, kind: 'bid', title: number ? `B${number} · ${name}` : name, to: `/bids?bidId=${bid.id}`, writtenAs: writtenAs(bid.address, heading), state: { kind: 'bid', outcome: bid.outcome, dateSent: bid.bid_date_sent }, totalCents: null, at: bid.updated_at }
}

function estimateLine(estimate: GatherEstimate, heading: string): GatherLine {
  const number = text(estimate.estimate_number)
  const name = text(estimate.title) || 'Untitled'
  return {
    id: estimate.id,
    kind: 'estimate',
    title: number ? `Estimate ${number} · ${name}` : name,
    to: number ? `/estimates/${number}` : '/estimates',
    writtenAs: writtenAs(estimate.for_address, heading),
    state: { kind: 'estimate', status: estimate.status },
    totalCents: typeof estimate.total_cents === 'number' ? estimate.total_cents : null,
    at: estimate.updated_at,
  }
}

/**
 * What is at the address, as sections in a fixed order: jobs, bids, estimates. Each is newest first. A kind with
 * nothing there has no section. A row the scope does not hold is left out, so a read that answered more than it was
 * asked draws only what is at the address.
 */
export function gatherSections(input: { scope: AddressScope; jobs: ReadonlyArray<GatherJob>; bids: ReadonlyArray<GatherBid>; estimates: ReadonlyArray<GatherEstimate> }): GatherSection[] {
  const { scope } = input
  const lines: Record<GatherKind, GatherLine[]> = {
    job: input.jobs.filter((j) => scope.jobIds.includes(j.id)).map((j) => jobLine(j, scope.address)),
    bid: input.bids.filter((b) => scope.bidIds.includes(b.id)).map((b) => bidLine(b, scope.address)),
    estimate: input.estimates.filter((e) => estimateIsAtAddress(e, scope)).map((e) => estimateLine(e, scope.address)),
  }
  return ORDER.filter((kind) => lines[kind].length > 0).map((kind) => ({ kind, title: SECTION_TITLE[kind], lines: [...lines[kind]].sort(newestFirst) }))
}

/** `Filed at 118 Old Quarry Trl, Sampleton, TX.`, then its development and how many ways it is written on file. */
export function gatherSentence(scope: Pick<AddressScope, 'address' | 'spellings' | 'development'>): string {
  const parts = [`Filed at ${val('address', oneSpace(scope.address))}.`]
  if (scope.development) parts.push(`It is in the development ${val('development', scope.development.name)}.`)
  if (scope.spellings.length > 1) parts.push(`It is written ${val('count', `${scope.spellings.length} ways`)} on file.`)
  return parts.join(' ')
}

/** A section's heading count: `2 jobs`. */
export function gatherSectionCount(section: Pick<GatherSection, 'kind' | 'lines'>): string {
  return `${section.lines.length} ${pluralNoun(SECTION_NOUN[section.kind], section.lines.length)}`
}

/** The words of an estimate's state, as the Estimates list says them. */
export function estimateStateWords(status: string | null | undefined): string {
  switch (status) {
    case 'draft':
      return 'Unsent'
    case 'sent':
      return 'Sent'
    case 'declined':
      return 'Declined'
    case 'customer_accepted':
      return 'Accepted'
    default:
      return text(status).replace(/_/g, ' ')
  }
}
