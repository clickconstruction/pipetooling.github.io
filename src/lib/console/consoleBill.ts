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
 * - *Bills held for a person* is the supply-house bills the reader could not finish that a person can act on: the
 *   count Materials → Supply houses says as *N need a person* (`heldBills`, its `standing.needPerson`). The read
 *   pages every supply-house bill, so the page makes it only while the Bill band is open (the person's answer of
 *   2026-12-08). A folded band's line stays reading until the band is opened.
 *
 * No React, no Supabase. A read that has not answered leaves its line reading. A read that failed says so.
 */
import { val } from '../valuesInPlace'
import type { ConsoleReader } from './consoleChain'
import type { SideRead } from './consoleLoad'
import { putPeopleRead, type BandSides, type OnceRead } from './onceRead'

/** The readers this file answers. The page counts these as wired. */
export const BILL_READERS = ['gc_reviews_waiting', 'supply_bills_held'] as const satisfies readonly ConsoleReader[]
export type BillReader = (typeof BILL_READERS)[number]

/** The step each of them is the people's side of. */
export const BILL_STEPS: Record<BillReader, string> = { gc_reviews_waiting: 'bill.gc_review', supply_bills_held: 'bill.supply' }

/** This week's GC review as its status hands it over: the GCs with bills out, and how many are certified. */
export type GcReviewWeek = { gcs_outstanding: number; gcs_certified: number }

/** Where the supply-house bills stand, as `heldBills` hands it over: every bill on file, and the ones a person can act on. */
export type HeldStanding = { bills: number; needPerson: number }

export type BillInput = {
  gcReview: OnceRead<GcReviewWeek>
  /** Read only once the Bill band has been open. */
  held: OnceRead<HeldStanding>
}

const n = (count: number): string => val('n', count.toLocaleString('en-US'))

/** The GCs nobody has certified this week, with how many of the week's GCs are certified. */
export function gcReviewRead(week: GcReviewWeek): SideRead {
  const all = Math.max(0, week.gcs_outstanding)
  if (all <= 0) return { count: 0 }
  const certified = Math.min(all, Math.max(0, week.gcs_certified))
  return { count: all - certified, more: `${n(certified)} of ${n(all)} ${all === 1 ? 'GC' : 'GCs'} certified this week.` }
}

/** The supply-house bills that need a person, with how many bills are on file. */
export function heldRead(standing: HeldStanding): SideRead {
  if (standing.needPerson <= 0) return { count: 0 }
  const bills = Math.max(standing.bills, standing.needPerson)
  return { count: standing.needPerson, more: `Of ${n(bills)} supply-house ${bills === 1 ? 'bill' : 'bills'} on file.` }
}

/** What the Bill band draws for the lines the page reads. */
export function billSides(input: BillInput): BandSides {
  const sides: BandSides = { reads: new Map(), closed: new Map() }
  putPeopleRead(sides, BILL_STEPS.gc_reviews_waiting, input.gcReview, gcReviewRead)
  putPeopleRead(sides, BILL_STEPS.supply_bills_held, input.held, heldRead)
  return sides
}
