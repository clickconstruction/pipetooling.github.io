/**
 * The Console, its Build band (punch list #463, step 3): the lines of that band the page reads, each through the
 * read its own page already makes, so the Console and that page cannot show two numbers.
 *
 * - *Time cards to approve* is the closed clock sessions that wait on approval, from the function the Dashboard's
 *   card counts by (`count_pending_clock_session_approvals`). The function answers nothing to a
 *   caller with no approval powers, and the line then reads empty.
 * - *Answers to chase* is the submittals shared three days or more that nobody has opened since, the Dashboard's
 *   own count (`summarizeSubmittalNudge`, its `unopened`). A submittal somebody opened and has not answered is
 *   not in it: no page counts those yet.
 *
 * No React, no Supabase. A read that has not answered leaves its line reading. A read that failed says so.
 */
import { val } from '../valuesInPlace'
import type { ConsoleReader } from './consoleChain'
import type { SideRead } from './consoleLoad'
import { putPeopleRead, type BandSides, type OnceRead } from './onceRead'

/** The readers this file answers. The page counts these as wired. */
export const BUILD_READERS = ['hours_to_approve', 'submittals_unanswered'] as const satisfies readonly ConsoleReader[]
export type BuildReader = (typeof BUILD_READERS)[number]

/** The step each of them is the people's side of. */
export const BUILD_STEPS: Record<BuildReader, string> = { hours_to_approve: 'build.hours', submittals_unanswered: 'build.submittals' }

/** The sessions that wait on approval as their read hands them over. */
export type HoursWaiting = { sessions: number; people: number; oldestWorkDate: string }

/** The shared submittals nobody has opened, as the Dashboard's read counts them. */
export type SubmittalsUnopened = { unopened: { count: number; first: { days: number } | null } }

export type BuildInput = {
  /** The sessions that wait on approval, null when none do. */
  hours: OnceRead<HoursWaiting | null>
  submittals: OnceRead<SubmittalsUnopened>
}

const n = (count: number): string => val('n', count.toLocaleString('en-US'))

/** The sessions that wait on approval, with the oldest day worked and how many people they are from. */
export function hoursRead(waiting: HoursWaiting | null): SideRead {
  if (!waiting || waiting.sessions <= 0) return { count: 0 }
  const people = waiting.people
  return { count: waiting.sessions, oldestYmd: waiting.oldestWorkDate, more: people > 0 ? `From ${n(people)} ${people === 1 ? 'person' : 'people'}.` : null }
}

/** The shared submittals nobody has opened, with how long ago the oldest was shared. */
export function submittalsRead(nudge: SubmittalsUnopened): SideRead {
  const { count, first } = nudge.unopened
  if (count <= 0) return { count: 0 }
  return { count, more: first ? `The oldest was shared ${n(first.days)} ${first.days === 1 ? 'day' : 'days'} ago and nobody has opened it.` : null }
}

/** What the Build band draws for the lines the page reads. */
export function buildSides(input: BuildInput): BandSides {
  const sides: BandSides = { reads: new Map(), closed: new Map() }
  putPeopleRead(sides, BUILD_STEPS.hours_to_approve, input.hours, hoursRead)
  putPeopleRead(sides, BUILD_STEPS.submittals_unanswered, input.submittals, submittalsRead)
  return sides
}
