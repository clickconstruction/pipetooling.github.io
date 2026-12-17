/**
 * The Day book door (to-dos/day-book): `/people?tab=day_book&dayb_from=<ymd>&dayb_to=<ymd>[&dayb_person=<user id>]`.
 *
 * Namespaced like the Review door (`reviewDoor.ts`): a bare `person=` is the Person
 * desk's own param and gets consumed, so this one carries a `dayb_` prefix. A manager
 * can send a link to one person's week (or month, `dayb_view=month`); the tab reads the params once on mount and
 * writes them back as the range or person changes, so the URL is always shareable.
 * Pure.
 */

const YMD = /^\d{4}-\d{2}-\d{2}$/

export type DayBookDoor = {
  from: string
  to: string
  person: string | null
  /** `month` opens the rhythm grid (PR 3); absent or anything else, the day list. */
  view?: 'week' | 'month'
}

export function dayBookDoorHref(door: DayBookDoor): string {
  const q = new URLSearchParams({ tab: 'day_book', dayb_from: door.from, dayb_to: door.to })
  if (door.person) q.set('dayb_person', door.person)
  if (door.view === 'month') q.set('dayb_view', 'month')
  return `/people?${q.toString()}`
}

/** Every param the door writes, besides `tab`. */
export const DAY_BOOK_DOOR_PARAMS = ['dayb_from', 'dayb_to', 'dayb_person', 'dayb_view'] as const

/**
 * Leaving the Day book: its params leave the URL with it. They used to stay behind on every
 * other tab of the page — inert there, but a link copied from the Bid Board carried a week
 * and a person's id it had nothing to do with. Mutates and returns `params`.
 */
export function dropDayBookDoorParams(params: URLSearchParams): URLSearchParams {
  for (const name of DAY_BOOK_DOOR_PARAMS) params.delete(name)
  return params
}

/** The Day book's `?tab=` on Bids, where it had a second door from v2.3735 until it moved to People → Review alone. */
export const DAY_BOOK_BIDS_TAB = 'day-book'

/**
 * Where an old Bids link to the Day book goes now: the People view on the same week, person and look. Null for any
 * other Bids address. Nothing else rides along, so a bid's id stays on Bids.
 */
export function dayBookHrefFromBids(search: string): string | null {
  const from = new URLSearchParams(search)
  if (from.get('tab') !== DAY_BOOK_BIDS_TAB) return null
  const to = new URLSearchParams({ tab: 'day_book' })
  for (const name of DAY_BOOK_DOOR_PARAMS) {
    const value = from.get(name)
    if (value) to.set(name, value)
  }
  return `/people?${to.toString()}`
}

/** The door's params from a search string, or null when the range is missing or malformed. */
export function parseDayBookDoor(search: string): DayBookDoor | null {
  const q = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search)
  if (q.get('tab') !== 'day_book') return null
  const from = q.get('dayb_from') ?? ''
  const to = q.get('dayb_to') ?? ''
  if (!YMD.test(from) || !YMD.test(to)) return null
  const person = (q.get('dayb_person') ?? '').trim() || null
  const view = q.get('dayb_view') === 'month' ? 'month' : 'week'
  return from <= to ? { from, to, person, view } : { from: to, to: from, person, view }
}
