/**
 * Bids → Estimators: who is on the page, and where each person's day on bids went. Pure.
 *
 * Until v2.9835 the page drew a column for every login with the estimator role and filled it from clock sessions put
 * on a bid. Estimators clock in to the office job, so the cells were empty, and a person who bids under another role
 * was not there at all. The bids of a day are kept at clock out (`bid_day_entries`, punch list #445) and their hours
 * are answered by `list_bid_hours` (punch list #475), so the page reads those.
 *
 * Who is on the page. A person who kept a bid on their day's list, or clocked onto one, in the thirty days read,
 * whatever their role, and anyone the office always shows. Robots, samples and testers never are
 * (`isActiveRosterPerson`), nor is a ZZ test account. An estimator with no bid work in those days is *quiet*: named in
 * a fold, with no column.
 *
 * What a day's line claims. *hours* is time on the clock that went to the bid. It is there once the day's clock is
 * approved. Until then the line says *seen*: the rough time the app had the bid in front.
 */
import { isActiveRosterPerson, type ActiveRosterRow } from '../people/activeRoster'
import { isZzTestName } from '../jobs/zzTestJobSweep'
import { companyWeekStartSundayContaining, ymdAddDays } from '../../utils/dateUtils'
import { bidHoursWords, type BidHoursRow } from './bidHours'

/** How many days back a person's bid work puts them on the page. */
export const ESTIMATOR_WINDOW_DAYS = 30

/** The first day a person's list of bids was kept. Days before it hold only time clocked straight onto a bid. */
export const BID_LISTS_BEGAN_YMD = '2026-11-30'

export type EstimatorPageUser = ActiveRosterRow & { id: string; name: string | null; role: string | null }

export type EstimatorPeople<T> = {
  /** Drawn, by name. */
  shown: T[]
  /** Estimators by role with no bid work in the window, by name. */
  quiet: T[]
  /** The robots' estimator logins, which the Robot Board shows. */
  robots: number
}

const byName = (a: { name: string | null }, b: { name: string | null }) => (a.name ?? '').trim().localeCompare((b.name ?? '').trim())

/** The people a person on this page may be: real, here, and not a test. A dev is one only when the office asks for them. */
export function canBeOnEstimatorsPage(u: EstimatorPageUser, opts: { includeDev?: boolean } = {}): boolean {
  const name = (u.name ?? '').trim()
  if (name === '' || name.toLowerCase() === 'delete' || isZzTestName(name)) return false
  return isActiveRosterPerson(u, { includeDev: opts.includeDev === true })
}

export function estimatorPeople<T extends EstimatorPageUser>(args: {
  users: readonly T[]
  /** Everyone with a kept or clocked bid in the window. */
  workedIds: ReadonlySet<string>
  /** Everyone the office always shows (`bid_estimators_extra_users`). */
  alwaysIds: ReadonlySet<string>
}): EstimatorPeople<T> {
  const shown: T[] = []
  const quiet: T[] = []
  let robots = 0
  for (const u of args.users) {
    if (u.is_digital_twin === true && u.role === 'estimator' && u.archived_at == null) robots += 1
    const always = args.alwaysIds.has(u.id)
    if (!canBeOnEstimatorsPage(u, { includeDev: always })) continue
    if (always || args.workedIds.has(u.id)) shown.push(u)
    else if (u.role === 'estimator') quiet.push(u)
  }
  return { shown: shown.sort(byName), quiet: quiet.sort(byName), robots }
}

// ---------- The week ----------

/** The company week on screen: the one that holds today, `back` weeks before it. Sunday first. */
export function estimatorWeekStart(todayYmd: string, back: number): string {
  const start = companyWeekStartSundayContaining(todayYmd) ?? todayYmd
  return ymdAddDays(start, -7 * Math.max(0, back))
}

/** The days read for a week: the thirty that end on its last day, or on today. */
export function estimatorWindow(weekStartYmd: string, todayYmd: string): { fromYmd: string; toYmd: string } {
  const last = ymdAddDays(weekStartYmd, 6)
  const toYmd = last < todayYmd ? last : todayYmd
  return { fromYmd: ymdAddDays(toYmd, -(ESTIMATOR_WINDOW_DAYS - 1)), toYmd }
}

/**
 * The days a week draws, oldest first: Monday to Friday up to today, and a Saturday or a Sunday only when somebody
 * worked on a bid that day. Today is always there.
 */
export function estimatorWeekDays(weekStartYmd: string, todayYmd: string, workedDays: ReadonlySet<string>): string[] {
  const out: string[] = []
  for (let i = 0; i < 7; i += 1) {
    const day = ymdAddDays(weekStartYmd, i)
    if (day > todayYmd) break
    const weekend = i === 0 || i === 6
    if (!weekend || day === todayYmd || workedDays.has(day)) out.push(day)
  }
  return out
}

// ---------- What a day went to ----------

export type EstimatorDayEntry = {
  bidId: string
  /** hours: on the clock for this bid. seen: in front in the app, the clock not approved yet. kept: on the list with neither. */
  kind: 'hours' | 'seen' | 'kept'
  seconds: number
}

/** One kept bid of a person's day. */
export type EstimatorKeptRow = { user_id: string; work_date: string; bid_id: string; seen_seconds: number | null }

/** Time clocked straight onto a bid, approved or not (`list_bid_estimators_window_hours`). */
export type EstimatorClockedRow = { user_id: string; work_date: string; bid_id: string; hours: number | string | null }

export const estimatorDayKey = (userId: string, ymd: string): string => `${userId}|${ymd}`

const KIND_ORDER = { hours: 0, seen: 1, kept: 2 } as const

/** Each person's days, a line a bid: the most time first, and time on the clock before time seen. */
export function estimatorDays(args: {
  kept: readonly EstimatorKeptRow[]
  clocked: readonly EstimatorClockedRow[]
  hours: readonly BidHoursRow[]
  fromYmd: string
  toYmd: string
}): Map<string, EstimatorDayEntry[]> {
  const inWindow = (ymd: string) => ymd >= args.fromYmd && ymd <= args.toYmd
  const days = new Map<string, Map<string, { hours: number; clocked: number; seen: number }>>()
  const at = (userId: string, ymd: string, bidId: string) => {
    const key = estimatorDayKey(userId, ymd)
    const day = days.get(key) ?? new Map<string, { hours: number; clocked: number; seen: number }>()
    days.set(key, day)
    const line = day.get(bidId) ?? { hours: 0, clocked: 0, seen: 0 }
    day.set(bidId, line)
    return line
  }
  for (const r of args.kept) if (inWindow(r.work_date)) at(r.user_id, r.work_date, r.bid_id).seen += Math.max(0, r.seen_seconds ?? 0)
  for (const r of args.clocked) {
    const h = Number(r.hours)
    if (inWindow(r.work_date) && Number.isFinite(h) && h > 0) at(r.user_id, r.work_date, r.bid_id).clocked += h * 3600
  }
  for (const r of args.hours) if (r.userId && inWindow(r.workDate)) at(r.userId, r.workDate, r.bidId).hours += r.seconds

  const out = new Map<string, EstimatorDayEntry[]>()
  for (const [key, day] of days) {
    const lines: EstimatorDayEntry[] = []
    for (const [bidId, v] of day) {
      // The approved figure wins. Time clocked onto a bid and not approved yet stands in until it is there.
      const onClock = v.hours > 0 ? v.hours : v.clocked
      if (onClock > 0) lines.push({ bidId, kind: 'hours', seconds: onClock })
      else if (v.seen > 0) lines.push({ bidId, kind: 'seen', seconds: v.seen })
      else lines.push({ bidId, kind: 'kept', seconds: 0 })
    }
    lines.sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || b.seconds - a.seconds || a.bidId.localeCompare(b.bidId))
    out.set(key, lines)
  }
  return out
}

/** Everyone with a line in the window, and every day somebody has one. */
export function estimatorWorked(days: ReadonlyMap<string, unknown>): { userIds: Set<string>; ymds: Set<string> } {
  const userIds = new Set<string>()
  const ymds = new Set<string>()
  for (const key of days.keys()) {
    const [userId, ymd] = key.split('|')
    if (userId) userIds.add(userId)
    if (ymd) ymds.add(ymd)
  }
  return { userIds, ymds }
}

/** What a line says of its time: '3 h 10 min', 'seen 35 min', or 'on the list' where no time was kept. */
export function estimatorEntryWords(e: EstimatorDayEntry): string {
  if (e.kind === 'hours') return bidHoursWords(e.seconds)
  if (e.kind === 'seen') return `seen ${bidHoursWords(e.seconds)}`
  return 'on the list'
}

/** A person's time over the days on screen: on the clock, and seen on the days whose clock is not approved yet. */
export function estimatorTotal(days: ReadonlyMap<string, readonly EstimatorDayEntry[]>, userId: string, ymds: readonly string[]): { hours: number; seen: number } {
  let hours = 0
  let seen = 0
  for (const ymd of ymds) {
    for (const e of days.get(estimatorDayKey(userId, ymd)) ?? []) {
      if (e.kind === 'hours') hours += e.seconds
      else seen += e.seconds
    }
  }
  return { hours, seen }
}

/** Each bid's whole time on the clock, over everyone and every day: what a line's share of its value is taken from. */
export function bidWholeSeconds(hours: readonly BidHoursRow[]): Map<string, number> {
  const out = new Map<string, number>()
  for (const r of hours) out.set(r.bidId, (out.get(r.bidId) ?? 0) + r.seconds)
  return out
}

/** A line's share of the bid's whole time, 0 to 100, or null for a line that is not time on the clock. */
export function estimatorEntryShare(e: EstimatorDayEntry, whole: ReadonlyMap<string, number>): number | null {
  if (e.kind !== 'hours') return null
  const total = Math.max(whole.get(e.bidId) ?? 0, e.seconds)
  return total > 0 ? (e.seconds / total) * 100 : null
}
