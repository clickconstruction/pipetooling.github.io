/**
 * A bid's kept days, read from the bid's side (punch list #469, step 5): the History window's *On the clock* chip.
 * The clock-out list of punch list #445 keeps a person's day as rows in `bid_day_entries`, one a person, a day and a
 * bid. This file turns the kept rows of one bid into one line a person a day: who, which day, what was done, and the
 * size the app saw from five minutes up. Pure.
 *
 * What a line claims. It is the label People → Hours draws on that person's day, read the other way. A size is rough
 * and is the time the app saw the bid in front. No time of day is drawn.
 *
 * Since punch list #475 a line also says the hours on the clock: that person's office hours of the day split onto
 * this bid (`list_bid_hours`, kind `split`), which is more than the size where the bid kept the clock while nothing
 * was seen. Hours clocked straight onto the bid (kind `clocked`) draw as lines of their own. Hours only, no dollars.
 */
import { formatWorkDateYmdFriendly, formatWorkDateYmdWeekdayShortFriendly } from '../../utils/dateUtils'
import { bidDayDidWord, bidDayLabelSize, type BidDayLabelKind } from '../clock/bidDayLabels'
import { bidHoursPersonKey, bidHoursSeenOnlyLine, bidHoursWords, type BidHoursRow } from './bidHours'

/** The chip's words, and the heading of its list. */
export const BID_ON_THE_CLOCK_LABEL = 'On the clock'

/** What the list says of itself, above its lines. */
export const BID_ON_THE_CLOCK_LEAD = 'Each line is a day a person kept this bid on their list at clock out, or clocked onto it. Hours are that day\'s time on the clock that went to this bid. A size is the rough time the app saw.'

/** What a line of hours clocked straight onto the bid says was done. */
export const BID_ON_THE_CLOCK_CLOCKED_DID = 'clocked onto the bid'

/** A kept day's kind, or hours clocked straight onto the bid. */
export type BidOnTheClockKind = BidDayLabelKind | 'clocked'

/** A kept row of the bid, as the read hands it over. */
export type BidOnTheClockRow = {
  userId: string
  /** The company day, `YYYY-MM-DD`. */
  workDate: string
  source: string
  seenSeconds: number | null
  tabs: readonly string[] | null
  changes: number | null
}

export type BidOnTheClockLine = {
  key: string
  userId: string
  who: string
  workDate: string
  /** 'Tue, Dec 1', with the year once the day is in another year than today. */
  day: string
  kind: BidOnTheClockKind
  /** What was done, in a word or two: 'priced', 'opened', 'added', 'clocked onto the bid'. */
  did: string
  /** '50 minutes seen', or '' under five minutes and for a bid added by hand. */
  size: string
  /** '3 h 32 min' on the clock for this bid that day, or '' where the read answered none. */
  hours: string
  /** The seconds behind `hours`. */
  seconds: number
  /** The day was kept before the times of day were kept, so its hours are seen time only. */
  seenOnly: boolean
}

/** What a line reads for a person whose name was not read. */
export const BID_ON_THE_CLOCK_NAMELESS = 'Someone'

/**
 * One line a person a day, the newest day first, then by name. The table holds one row a person, a day and a bid, so
 * a second row of the same person and day is left out. `hours` is what `list_bid_hours` answered for the bid: a
 * kept day takes its split hours, and hours clocked straight onto the bid make lines of their own.
 */
export function bidOnTheClockLines(
  rows: ReadonlyArray<BidOnTheClockRow>,
  nameOf: (userId: string) => string | null | undefined,
  todayYmd: string,
  hours: ReadonlyArray<BidHoursRow> = [],
): BidOnTheClockLine[] {
  const seen = new Set<string>()
  const out: BidOnTheClockLine[] = []
  const split = new Map<string, { seconds: number; seenOnly: boolean }>()
  for (const h of hours) {
    if (h.kind !== 'split' || !h.userId) continue
    const key = `${h.userId}-${h.workDate}`
    const cur = split.get(key) ?? { seconds: 0, seenOnly: false }
    split.set(key, { seconds: cur.seconds + h.seconds, seenOnly: cur.seenOnly || h.basis === 'seen_only' })
  }
  const dayWords = (ymd: string) => (ymd.slice(0, 4) === todayYmd.slice(0, 4) ? formatWorkDateYmdWeekdayShortFriendly(ymd) : formatWorkDateYmdFriendly(ymd))
  for (const r of rows) {
    if (!r.userId || !/^\d{4}-\d{2}-\d{2}$/.test(r.workDate)) continue
    const key = `${r.userId}-${r.workDate}`
    if (seen.has(key)) continue
    seen.add(key)
    const kind: BidDayLabelKind = r.source === 'person' ? 'added' : (r.changes ?? 0) > 0 ? 'changed' : 'opened'
    const size = kind === 'added' ? '' : bidDayLabelSize(Math.max(0, r.seenSeconds ?? 0))
    const took = split.get(key)
    out.push({
      key,
      userId: r.userId,
      who: (nameOf(r.userId) ?? '').trim() || BID_ON_THE_CLOCK_NAMELESS,
      workDate: r.workDate,
      day: dayWords(r.workDate),
      kind,
      did: bidDayDidWord(kind, r.tabs ?? []),
      size: size ? `${size} seen` : '',
      hours: took ? bidHoursWords(took.seconds) : '',
      seconds: took?.seconds ?? 0,
      seenOnly: took?.seenOnly ?? false,
    })
  }
  // Hours clocked straight onto the bid: one line a person a day, beside any kept day of theirs.
  const clocked = new Map<string, BidOnTheClockLine>()
  for (const h of hours) {
    if (h.kind !== 'clocked') continue
    const key = `clocked-${bidHoursPersonKey(h)}-${h.workDate}`
    const cur = clocked.get(key)
    const seconds = (cur?.seconds ?? 0) + h.seconds
    clocked.set(key, {
      key,
      userId: h.userId ?? bidHoursPersonKey(h),
      who: (h.userId ? (nameOf(h.userId) ?? '').trim() : '') || h.personName || BID_ON_THE_CLOCK_NAMELESS,
      workDate: h.workDate,
      day: dayWords(h.workDate),
      kind: 'clocked',
      did: BID_ON_THE_CLOCK_CLOCKED_DID,
      size: '',
      hours: bidHoursWords(seconds),
      seconds,
      seenOnly: false,
    })
  }
  out.push(...clocked.values())
  return out.sort((a, b) => (a.workDate === b.workDate ? a.who.localeCompare(b.who) : a.workDate < b.workDate ? 1 : -1))
}

/**
 * The count under the chip's list: '1 day kept', '4 days kept by 2 people', and with hours clocked straight onto
 * the bid '2 days kept and 1 day clocked onto the bid by 2 people'. A clocked line is never counted as a kept day.
 *
 * A line is one person on one day, so the days are counted apart from the lines (finding 1028): two people who kept
 * the same day are '1 day kept by 2 people', never two days.
 */
export function bidOnTheClockCountWords(lines: ReadonlyArray<Pick<BidOnTheClockLine, 'userId' | 'workDate'> & { kind?: BidOnTheClockKind }>): string {
  const daysOf = (of: (kind: BidOnTheClockKind | undefined) => boolean) => new Set(lines.filter((l) => of(l.kind)).map((l) => l.workDate)).size
  const clocked = daysOf((kind) => kind === 'clocked')
  const kept = daysOf((kind) => kind !== 'clocked')
  const people = new Set(lines.map((l) => l.userId)).size
  const count = (n: number, what: string) => `${n.toLocaleString('en-US')} ${n === 1 ? 'day' : 'days'} ${what}`
  const days = [kept > 0 || clocked === 0 ? count(kept, 'kept') : '', clocked > 0 ? count(clocked, BID_ON_THE_CLOCK_CLOCKED_DID) : ''].filter(Boolean).join(' and ')
  return people > 1 ? `${days} by ${people} people` : days
}

/**
 * The hours under the chip's list: '7 h 20 min on the clock', with '2 days are seen time only before 2 Dec 2026'
 * after it where some days are older ones. '' where the read answered no hours.
 */
export function bidOnTheClockHoursWords(lines: ReadonlyArray<Pick<BidOnTheClockLine, 'seconds' | 'seenOnly'>>): string {
  const seconds = lines.reduce((s, l) => s + l.seconds, 0)
  if (!(seconds > 0)) return ''
  const older = bidHoursSeenOnlyLine(lines.filter((l) => l.seenOnly).length)
  return older ? `${bidHoursWords(seconds)} on the clock. ${older}` : `${bidHoursWords(seconds)} on the clock`
}
