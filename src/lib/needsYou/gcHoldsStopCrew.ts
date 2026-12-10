/**
 * An unsigned change order is about to stop a crew (punch list #507, decision 7).
 *
 * A change order that is a draft or sent holds the work ticked on it. Its row in the Change orders window counts the
 * days until that stops a crew. This is the same fact on the Dashboard's Needs you, for the people who can end it:
 * the GC money team, who get the signature or press **Let it start**. It sends no push and no email.
 *
 * The line counts on stored facts alone (`holdsStoppingCrew`, `gc/holdsStopCrewRead.ts`): a held bar with no real
 * finish day whose planned start is three days off or fewer. The row asks the line's percent done, which only the GC
 * page's own load can work out. So the two differ in one case: a held line the bills put at 100% whose bar has no
 * real finish day. The line then names a change order whose row shows no count. It never names one too few.
 *
 * This file is the words and the shape, with no import, so the Dashboard's own chunk does not grow.
 */

/** One unsigned change order whose hold is three days or fewer from stopping a crew, or has stopped one. */
export type GcHoldStopCrewRow = {
  changeOrderId: string
  projectId: string
  number: number
  /** Days from today to the soonest held bar's planned start. Zero: today. Negative: it has passed. */
  daysLeft: number
}

export type GcHoldsStopCrew = {
  /** The soonest first. */
  rows: GcHoldStopCrewRow[]
}

/** The line's title: it counts change orders, never held lines. */
export function gcHoldsStopCrewTitle(n: number): string {
  return n === 1 ? 'An unsigned change order is about to stop a crew' : `${n} unsigned change orders are about to stop a crew`
}

/** The soonest one's day, and the two ways to end it. */
export function gcHoldsStopCrewDetail(daysLeft: number): string {
  const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`
  const when = daysLeft > 0 ? `The work it holds starts in ${days(daysLeft)}.` : daysLeft === 0 ? 'The work it holds starts today.' : `The work it holds was planned to start ${days(-daysLeft)} ago.`
  return `${when} Get the signature, or let it start.`
}

export const GC_HOLDS_STOP_CREW_ACTION = 'Change orders'

/** The door: that job's Change orders window when every row is on one job, else GC projects. */
export function gcHoldsStopCrewHref(projectIds: readonly string[]): string {
  const jobs = [...new Set(projectIds.filter(Boolean))]
  return jobs.length === 1 ? `/gc?changes=${jobs[0]}` : '/gc'
}
