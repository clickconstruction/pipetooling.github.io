/**
 * Bids → Estimators: the bids still to send, and who has each one. Pure.
 *
 * Every open bid lands in exactly one place. It sits with its estimator when that person is on the page. Otherwise it
 * sits with whoever worked on it last in the thirty days read. A bid with neither is *unattended*: nobody is working
 * it, as far as the clock-out lists and the clock can say.
 */
import { isWeekendYmd } from '../salariedPayrollDays'
import { formatWorkDateYmdFriendly, formatWorkDateYmdWeekdayShortFriendly, ymdAddDays } from '../../utils/dateUtils'
import { getSubmissionSectionKey } from './submissionSections'
import { isRobotBid } from '../bidBoardScope'
import { isZzBidName } from './bidPickerRobots'
import type { EstimatorDayEntry } from './estimatorWeek'

export type OpenBid = {
  id: string
  bid_number: string | null
  service_type_id: string | null
  project_name: string | null
  bid_due_date: string | null
  bid_value: number | null
  outcome: string | null
  bid_date_sent: string | null
  estimator_id: string | null
  created_by: string | null
  /** The bid has counted rows. Null when the reader cannot tell. */
  hasCounts: boolean | null
}

/** The people's bids still to send: no send date, no outcome, and not a robot's or a ZZ test's. */
export function openBidsToSend<T extends OpenBid>(bids: readonly T[], twinIds: ReadonlySet<string>): T[] {
  return bids.filter((b) => getSubmissionSectionKey(b) === 'unsent' && !isRobotBid(b, twinIds) && !isZzBidName(b.project_name)).sort(byDue)
}

/** The soonest due first, a bid with no due date last, then by number. */
function byDue(a: OpenBid, b: OpenBid): number {
  if (a.bid_due_date !== b.bid_due_date) {
    if (!a.bid_due_date) return 1
    if (!b.bid_due_date) return -1
    return a.bid_due_date < b.bid_due_date ? -1 : 1
  }
  return (a.bid_number ?? '').localeCompare(b.bid_number ?? '', 'en', { numeric: true }) || a.id.localeCompare(b.id)
}

export const openBidPriced = (b: Pick<OpenBid, 'bid_value'>): boolean => Number(b.bid_value) > 0

/** How far along it is, in the words of the row. */
export function openBidState(b: Pick<OpenBid, 'bid_value' | 'hasCounts'>): string {
  if (openBidPriced(b)) return 'Priced, not sent'
  if (b.hasCounts === null) return 'Not priced'
  return b.hasCounts ? 'Counted, not priced' : 'Not counted'
}

/** The next day the office works: a Friday's and a weekend's is Monday. */
export function nextOfficeDay(todayYmd: string): string {
  let day = ymdAddDays(todayYmd, 1)
  while (isWeekendYmd(day)) day = ymdAddDays(day, 1)
  return day
}

export type DueTone = 'past' | 'soon' | 'later' | 'none'

export function dueTone(dueYmd: string | null, todayYmd: string): DueTone {
  if (!dueYmd) return 'none'
  if (dueYmd < todayYmd) return 'past'
  return dueYmd <= nextOfficeDay(todayYmd) ? 'soon' : 'later'
}

export function dueWords(dueYmd: string | null, todayYmd: string): string {
  if (!dueYmd) return 'no due date'
  if (dueYmd === todayYmd) return 'due today'
  if (dueYmd === ymdAddDays(todayYmd, 1)) return 'due tomorrow'
  // A bid left over from another year says which.
  const day = dueYmd.slice(0, 4) === todayYmd.slice(0, 4) ? formatWorkDateYmdWeekdayShortFriendly(dueYmd) : formatWorkDateYmdFriendly(dueYmd)
  return `${dueYmd < todayYmd ? 'was due' : 'due'} ${day}`
}

export type OpenBidPlaces<T> = {
  /** Each shown person's bids, the soonest due first. */
  byPerson: Map<string, T[]>
  unattended: T[]
}

export function placeOpenBids<T extends OpenBid>(args: {
  bids: readonly T[]
  days: ReadonlyMap<string, readonly EstimatorDayEntry[]>
  shownIds: ReadonlySet<string>
}): OpenBidPlaces<T> {
  const last = new Map<string, { userId: string; ymd: string; seconds: number }>()
  for (const [key, entries] of args.days) {
    const [userId = '', ymd = ''] = key.split('|')
    if (!args.shownIds.has(userId)) continue
    for (const e of entries) {
      const had = last.get(e.bidId)
      if (!had || ymd > had.ymd || (ymd === had.ymd && e.seconds > had.seconds)) last.set(e.bidId, { userId, ymd, seconds: e.seconds })
    }
  }
  const byPerson = new Map<string, T[]>()
  const unattended: T[] = []
  for (const b of args.bids) {
    const holder = b.estimator_id && args.shownIds.has(b.estimator_id) ? b.estimator_id : last.get(b.id)?.userId
    if (!holder) unattended.push(b)
    else byPerson.set(holder, [...(byPerson.get(holder) ?? []), b])
  }
  return { byPerson, unattended }
}

/** Due by the next office day with no price on them, and past due with no send. */
export function dueCounts<T extends OpenBid>(bids: readonly T[], todayYmd: string): { soonNotPriced: T[]; pastDue: T[] } {
  return {
    soonNotPriced: bids.filter((b) => dueTone(b.bid_due_date, todayYmd) === 'soon' && !openBidPriced(b)),
    pastDue: bids.filter((b) => dueTone(b.bid_due_date, todayYmd) === 'past'),
  }
}

/** 'due by tomorrow', or 'due by Mon, Dec 21' ahead of a weekend. */
export function soonWords(todayYmd: string): string {
  const next = nextOfficeDay(todayYmd)
  return next === ymdAddDays(todayYmd, 1) ? 'due by tomorrow' : `due by ${formatWorkDateYmdWeekdayShortFriendly(next)}`
}
