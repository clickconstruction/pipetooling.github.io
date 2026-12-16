/**
 * The Console, its Sales band (punch list #463, step 3): the lines of that band the page reads, each through the
 * read and the kernel its own page already counts by, so the Console and that page cannot show two numbers.
 *
 * - *GCs to call* is the promised calls that are due: the Dashboard's own count (`bidFollowupsDue`). Only a day
 *   somebody picked counts. The Call queue's seven-day default reminds nobody, there or here.
 * - *Papers waiting on a signature* is what Documents → Agreements counts under **Job contracts** and **Waiting on
 *   a signature**, through that chip's own count (`countAgreementsWaiting`), and the line's door opens the tab on
 *   those two chips (finding 886). Until v2.9357 it was the contract watch's live jobs, a number no page showed.
 *   The line's second sentence is how many of them went out seven days ago or more.
 * - *Won jobs with no account* is the won and started bids whose job still owes a supply house an account: the
 *   count Bids → Job accounts shows with the trade pill cleared, through the Bid Board's own function and kernel
 *   (`loadJobAccountsMissing` over `countBidsMissingAccounts`). With a trade picked the board counts that trade
 *   alone. The line's second sentence is how many accounts are still to open on those jobs.
 *
 * No React, no Supabase. A read that has not answered leaves its line reading. A read that failed says so.
 */
import type { JobAccountsMissing } from '../bids/bidBoardJobAccounts'
import type { BidFollowupsDue } from '../bids/bidFollowupsDue'
import { CONTRACT_STALE_DAYS } from '../jobs/jobContractNudge'
import { val } from '../valuesInPlace'
import type { ConsoleReader } from './consoleChain'
import type { SideRead } from './consoleLoad'
import { putPeopleRead, type BandSides, type OnceRead } from './onceRead'

/** The readers this file answers. The page counts these as wired. */
export const SALES_READERS = ['gcs_to_call', 'papers_unsigned', 'job_accounts_missing'] as const satisfies readonly ConsoleReader[]
export type SalesReader = (typeof SALES_READERS)[number]

/** The step each of them is the people's side of. */
export const SALES_STEPS: Record<SalesReader, string> = { gcs_to_call: 'sales.chase', papers_unsigned: 'sales.sign', job_accounts_missing: 'sales.account' }

/** What Agreements counts under Job contracts and Waiting on a signature, with how long they have waited where that was read. */
export type PapersWaiting = { count: number; oldestDay: string | null; quiet: number | null }

/** The moment seven days before `nowMs`: a paper sent then or before has been quiet as long as the contract watch waits. */
export const papersQuietAtIso = (nowMs: number): string => new Date(nowMs - CONTRACT_STALE_DAYS * 86_400_000).toISOString()

export type SalesInput = {
  /** The promised calls that are due, null when none are. */
  calls: OnceRead<BidFollowupsDue | null>
  /** The job contracts waiting on a signature, as Agreements counts them. */
  papers: OnceRead<PapersWaiting>
  /** The won bids whose job still owes a supply house an account, as the Bid Board counts them in every trade. */
  accounts: OnceRead<JobAccountsMissing>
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

/** The job contracts waiting on a signature, with the day the oldest was sent. */
export function papersRead(papers: PapersWaiting): SideRead {
  if (papers.count <= 0) return { count: 0 }
  const quiet = papers.quiet ?? 0
  return {
    count: papers.count,
    oldestYmd: papers.oldestDay,
    more: quiet > 0 ? `${n(quiet)} sent ${CONTRACT_STALE_DAYS} days ago or more.` : null,
  }
}

/** The won jobs that still owe a supply house an account, with how many accounts are still to open on them. */
export function accountsRead(missing: JobAccountsMissing): SideRead {
  if (missing.jobs <= 0) return { count: 0 }
  const houses = missing.houses
  return { count: missing.jobs, more: houses > 0 ? `${n(houses)} supply-house ${houses === 1 ? 'account is' : 'accounts are'} still to open.` : null }
}

/** What the Sales band draws for the lines the page reads. */
export function salesSides(input: SalesInput): BandSides {
  const sides: BandSides = { reads: new Map(), closed: new Map() }
  putPeopleRead(sides, SALES_STEPS.gcs_to_call, input.calls, callsRead)
  putPeopleRead(sides, SALES_STEPS.papers_unsigned, input.papers, papersRead)
  putPeopleRead(sides, SALES_STEPS.job_accounts_missing, input.accounts, accountsRead)
  return sides
}
