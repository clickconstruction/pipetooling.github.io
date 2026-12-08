/**
 * The Console, its Bill band (punch list #463, step 3): the lines of that band the page reads, each through the
 * read its own page already makes, so the Console and that page cannot show two numbers.
 *
 * - *GCs waiting on this week's review* is the GCs with bills out whose bills nobody has certified this week: the
 *   week's GCs less the certified ones, from the status the Dashboard's banner and GC Review read
 *   (`gc_review_week_status`, through `fetchGcReviewWeekStatus`). The line's second sentence is the banner's own,
 *   *3 of 7 GCs certified this week*. The words said *bills* until the person's answer of 2026-12-08: the count is
 *   of GCs, so the words name GCs. A GC certified and not yet sent its statement is not here. That send is the
 *   Collect band's.
 *
 * No React, no Supabase. A read that has not answered leaves its line reading. A read that failed says so.
 */
import { val } from '../valuesInPlace'
import type { ConsoleReader } from './consoleChain'
import type { SideRead } from './consoleLoad'
import { putPeopleRead, type BandSides, type OnceRead } from './onceRead'

/** The readers this file answers. The page counts these as wired. */
export const BILL_READERS = ['gc_reviews_waiting'] as const satisfies readonly ConsoleReader[]
export type BillReader = (typeof BILL_READERS)[number]

/** The step each of them is the people's side of. */
export const BILL_STEPS: Record<BillReader, string> = { gc_reviews_waiting: 'bill.gc_review' }

/** This week's GC review as its status hands it over: the GCs with bills out, and how many are certified. */
export type GcReviewWeek = { gcs_outstanding: number; gcs_certified: number }

export type BillInput = {
  gcReview: OnceRead<GcReviewWeek>
}

const n = (count: number): string => val('n', count.toLocaleString('en-US'))

/** The GCs nobody has certified this week, with how many of the week's GCs are certified. */
export function gcReviewRead(week: GcReviewWeek): SideRead {
  const all = Math.max(0, week.gcs_outstanding)
  if (all <= 0) return { count: 0 }
  const certified = Math.min(all, Math.max(0, week.gcs_certified))
  return { count: all - certified, more: `${n(certified)} of ${n(all)} ${all === 1 ? 'GC' : 'GCs'} certified this week.` }
}

/** What the Bill band draws for the lines the page reads. */
export function billSides(input: BillInput): BandSides {
  const sides: BandSides = { reads: new Map(), closed: new Map() }
  putPeopleRead(sides, BILL_STEPS.gc_reviews_waiting, input.gcReview, gcReviewRead)
  return sides
}
