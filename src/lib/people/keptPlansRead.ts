/**
 * What People → HR → *Waiting on you* asks the table for (punch list #315, the audit's fault on v2.8071). Pure.
 *
 * The list used to read the oldest 200 rows of waiting and stale plans together. A stale plan is never removed, so in
 * time the stale ones would fill the 200 and the newest waiting plans would fall off the list with no word. The read
 * is two now: every waiting plan, oldest first, and the stale ones of the last days alone, newest first. The list
 * shows a stale plan for a week of the app's calendar days (`keptPlansToShow`). Late in a day, the first minute of
 * the seventh day back is almost eight days gone, and an hour more in the week the clocks go back. So the stale read
 * reaches nine days back in hours, and the list's own rule narrows it.
 */

/** The most waiting plans one read brings back. Past it the list says how many more wait. */
export const KEPT_PLANS_WAITING_CAP = 200

/** The most stale plans one read brings back: the newest, a week's worth. */
export const KEPT_PLANS_STALE_CAP = 50

/** How far back the stale read reaches, in days: the week the list shows, and two days over for the hour of the day and a clock change. */
export const KEPT_PLANS_STALE_READ_DAYS = 9

const DAY_MS = 24 * 60 * 60 * 1000

/** The instant the stale read starts from: a stale plan decided before it is not read. */
export function keptPlansStaleSinceIso(nowMs: number): string {
  return new Date(nowMs - KEPT_PLANS_STALE_READ_DAYS * DAY_MS).toISOString()
}

/** How many waiting plans the read left behind: the table's own count less the rows it brought back. */
export function keptPlansNotListed(listed: number, total: number | null | undefined): number {
  return typeof total === 'number' && Number.isFinite(total) ? Math.max(0, Math.floor(total) - listed) : 0
}

/** The line under the list when the read left waiting plans behind, or null when it brought every one. */
export function keptPlansNotListedWords(notListed: number): string | null {
  if (notListed <= 0) return null
  return notListed === 1 ? 'One newer plan waits and is not listed here.' : `${notListed.toLocaleString('en-US')} newer plans wait and are not listed here.`
}
