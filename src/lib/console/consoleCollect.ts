/**
 * The Console, its Collect band (punch list #463, step 3): the lines of that band the page reads, each through the
 * read its own page already makes, so the Console and that page cannot show two numbers.
 *
 * - *Releases owed* is the conditional lien releases whose money has landed and whose unconditional release has
 *   not been issued: the Dashboard's own count, and the list Lien desk → Payoffs opens (`loadLienReleasesOwed`).
 * - *Payments with no job* is the bank payments that still have money to set against a bill, by the reader's own
 *   bank filter: the count Accounts receivable shows the same reader (`loadArBankUnallocatedCount`).
 * - *Returned checks to answer* is the open cases of a check that came back, on a job or not: the count the
 *   Dashboard's card prefers, and the cases Accounts receivable lists on top (`loadOpenArReturnCases`).
 *
 * No React, no Supabase. A read that has not answered leaves its line reading. A read that failed says so.
 */
import { calendarYmdInAppTzFromIso } from '../../utils/dateUtils'
import { val } from '../valuesInPlace'
import type { ConsoleReader } from './consoleChain'
import type { SideRead } from './consoleLoad'
import { putPeopleRead, type BandSides, type OnceRead } from './onceRead'

/** The readers this file answers. The page counts these as wired. */
export const COLLECT_READERS = ['payments_with_no_job', 'returned_checks', 'lien_releases_owed'] as const satisfies readonly ConsoleReader[]
export type CollectReader = (typeof COLLECT_READERS)[number]

/** The step each of them is the people's side of. */
export const COLLECT_STEPS: Record<CollectReader, string> = { payments_with_no_job: 'collect.bank', returned_checks: 'collect.returned', lien_releases_owed: 'collect.release' }

/** The releases owed as their read hands them over: how many, and the jobs they are on. */
export type ReleasesOwed = { count: number; jobIds: readonly string[] }

/** An open case of a check that came back, as its read hands it over. */
export type ReturnedCase = { opened_at: string | null }

export type CollectInput = {
  /** How many bank payments still have money to set against a bill. */
  bank: OnceRead<number>
  returned: OnceRead<readonly ReturnedCase[]>
  releases: OnceRead<ReleasesOwed>
}

const n = (count: number): string => val('n', count.toLocaleString('en-US'))

/** The releases owed, with how many jobs they are on. */
export function releasesRead(owed: ReleasesOwed): SideRead {
  if (owed.count <= 0) return { count: 0 }
  const jobs = new Set(owed.jobIds).size
  return { count: owed.count, more: jobs > 0 ? `On ${n(jobs)} ${jobs === 1 ? 'job' : 'jobs'}.` : null }
}

/** The bank payments that still have money to set against a bill. */
export function bankRead(count: number): SideRead {
  return { count: Math.max(0, count) }
}

/** The open cases of a check that came back, with the day the oldest was opened. */
export function returnedRead(cases: readonly ReturnedCase[]): SideRead {
  if (cases.length === 0) return { count: 0 }
  const days = cases.map((c) => (c.opened_at ? calendarYmdInAppTzFromIso(c.opened_at) : '')).filter((ymd) => ymd !== '').sort()
  return { count: cases.length, oldestYmd: days[0] ?? null }
}

/** What the Collect band draws for the lines the page reads. */
export function collectSides(input: CollectInput): BandSides {
  const sides: BandSides = { reads: new Map(), closed: new Map() }
  putPeopleRead(sides, COLLECT_STEPS.payments_with_no_job, input.bank, bankRead)
  putPeopleRead(sides, COLLECT_STEPS.returned_checks, input.returned, returnedRead)
  putPeopleRead(sides, COLLECT_STEPS.lien_releases_owed, input.releases, releasesRead)
  return sides
}
