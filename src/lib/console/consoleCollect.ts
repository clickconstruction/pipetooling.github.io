/**
 * The Console, its Collect band (punch list #463, step 3): the lines of that band the page reads, each through the
 * read its own page already makes, so the Console and that page cannot show two numbers.
 *
 * - *Releases owed* is the conditional lien releases whose money has landed and whose unconditional release has
 *   not been issued: the Dashboard's own count, and the list Lien desk → Payoffs opens (`loadLienReleasesOwed`).
 *
 * No React, no Supabase. A read that has not answered leaves its line reading. A read that failed says so.
 */
import { val } from '../valuesInPlace'
import type { ConsoleReader } from './consoleChain'
import type { SideRead } from './consoleLoad'
import { putPeopleRead, type BandSides, type OnceRead } from './onceRead'

/** The readers this file answers. The page counts these as wired. */
export const COLLECT_READERS = ['lien_releases_owed'] as const satisfies readonly ConsoleReader[]
export type CollectReader = (typeof COLLECT_READERS)[number]

/** The step each of them is the people's side of. */
export const COLLECT_STEPS: Record<CollectReader, string> = { lien_releases_owed: 'collect.release' }

/** The releases owed as their read hands them over: how many, and the jobs they are on. */
export type ReleasesOwed = { count: number; jobIds: readonly string[] }

export type CollectInput = {
  releases: OnceRead<ReleasesOwed>
}

const n = (count: number): string => val('n', count.toLocaleString('en-US'))

/** The releases owed, with how many jobs they are on. */
export function releasesRead(owed: ReleasesOwed): SideRead {
  if (owed.count <= 0) return { count: 0 }
  const jobs = new Set(owed.jobIds).size
  return { count: owed.count, more: jobs > 0 ? `On ${n(jobs)} ${jobs === 1 ? 'job' : 'jobs'}.` : null }
}

/** What the Collect band draws for the lines the page reads. */
export function collectSides(input: CollectInput): BandSides {
  const sides: BandSides = { reads: new Map(), closed: new Map() }
  putPeopleRead(sides, COLLECT_STEPS.lien_releases_owed, input.releases, releasesRead)
  return sides
}
