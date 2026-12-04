/**
 * The Console, its Sales band (punch list #463, step 3): the lines of that band the page reads, each through the
 * read and the kernel its own page already counts by, so the Console and that page cannot show two numbers.
 *
 * - *GCs to call* is the promised calls that are due: the Dashboard's own count (`bidFollowupsDue`). Only a day
 *   somebody picked counts. The Call queue's seven-day default reminds nobody, there or here.
 * - *Papers waiting on a signature* is the live jobs whose agreement is sent and not signed, from the contract
 *   watch's own coverage (`summarizeContractNudge`). The watch's card counts the ones quiet for seven days, and
 *   that number is the line's second sentence.
 *
 * No React, no Supabase. A read that has not answered leaves its line reading. A read that failed says so.
 */
import type { BidFollowupsDue } from '../bids/bidFollowupsDue'
import { CONTRACT_STALE_DAYS, type ContractNudgeSummary } from '../jobs/jobContractNudge'
import { val } from '../valuesInPlace'
import { calendarYmdInAppTzFromIso } from '../../utils/dateUtils'
import type { ConsoleReader } from './consoleChain'
import type { SideRead } from './consoleLoad'
import { putPeopleRead, type BandSides, type OnceRead } from './onceRead'

/** The readers this file answers. The page counts these as wired. */
export const SALES_READERS = ['gcs_to_call', 'papers_unsigned'] as const satisfies readonly ConsoleReader[]
export type SalesReader = (typeof SALES_READERS)[number]

/** The step each of them is the people's side of. */
export const SALES_STEPS: Record<SalesReader, string> = { gcs_to_call: 'sales.chase', papers_unsigned: 'sales.sign' }

export type SalesInput = {
  /** The promised calls that are due, null when none are. */
  calls: OnceRead<BidFollowupsDue | null>
  /** The contract watch's summary. */
  papers: OnceRead<Pick<ContractNudgeSummary, 'coverage' | 'stale'>>
}

const n = (count: number): string => val('n', count.toLocaleString('en-US'))

/** The promised calls that are due, as the builders to call. A call with no builder's name still counts as one to make. */
export function callsRead(due: BidFollowupsDue | null): SideRead {
  if (!due || due.count <= 0) return { count: 0 }
  const builders = Math.max(1, due.names.length)
  const calls = `${n(due.count)} promised ${due.count === 1 ? 'call is' : 'calls are'} due.`
  const past = due.overdueCount > 0 ? ` ${n(due.overdueCount)} ${due.overdueCount === 1 ? 'is' : 'are'} past the day picked.` : ''
  return { count: builders, more: `${calls}${past}` }
}

/** The live jobs whose agreement is out and not signed, with the day the oldest was sent. */
export function papersRead(summary: Pick<ContractNudgeSummary, 'coverage' | 'stale'>): SideRead {
  let waiting = 0
  let oldest: string | null = null
  for (const cov of summary.coverage.values()) {
    if (cov.kind !== 'sent') continue
    waiting += 1
    if (cov.sentAt && (oldest == null || cov.sentAt < oldest)) oldest = cov.sentAt
  }
  if (waiting === 0) return { count: 0 }
  const quiet = summary.stale.count
  return {
    count: waiting,
    oldestYmd: oldest ? calendarYmdInAppTzFromIso(oldest) : null,
    more: quiet > 0 ? `${n(quiet)} sent ${CONTRACT_STALE_DAYS} days ago or more.` : null,
  }
}

/** What the Sales band draws for the lines the page reads. */
export function salesSides(input: SalesInput): BandSides {
  const sides: BandSides = { reads: new Map(), closed: new Map() }
  putPeopleRead(sides, SALES_STEPS.gcs_to_call, input.calls, callsRead)
  putPeopleRead(sides, SALES_STEPS.papers_unsigned, input.papers, papersRead)
  return sides
}
