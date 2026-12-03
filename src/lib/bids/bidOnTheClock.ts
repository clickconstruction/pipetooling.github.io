/**
 * A bid's kept days, read from the bid's side (punch list #469, step 5): the History window's *On the clock* chip.
 * The clock-out list of punch list #445 keeps a person's day as rows in `bid_day_entries`, one a person, a day and a
 * bid. This file turns the kept rows of one bid into one line a person a day: who, which day, what was done, and the
 * size the app saw from five minutes up. Pure.
 *
 * What a line claims. It is the label People → Hours draws on that person's day, read the other way. A size is rough
 * and is the time the app saw the bid in front. It is never hours on the clock: punch list #475 owns those. No time
 * of day is drawn.
 */
import { formatWorkDateYmdFriendly, formatWorkDateYmdWeekdayShortFriendly } from '../../utils/dateUtils'
import { bidDayDidWord, bidDayLabelSize, type BidDayLabelKind } from '../clock/bidDayLabels'

/** The chip's words, and the heading of its list. */
export const BID_ON_THE_CLOCK_LABEL = 'On the clock'

/** What the list says of itself, above its lines. */
export const BID_ON_THE_CLOCK_LEAD = 'Each line is a day a person kept this bid on their list at clock out. A size is rough and is never hours on the clock.'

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
  kind: BidDayLabelKind
  /** What was done, in a word or two: 'priced', 'opened', 'added'. */
  did: string
  /** '50 minutes seen', or '' under five minutes and for a bid added by hand. */
  size: string
}

/** What a line reads for a person whose name was not read. */
export const BID_ON_THE_CLOCK_NAMELESS = 'Someone'

/**
 * One line a person a day, the newest day first, then by name. The table holds one row a person, a day and a bid, so
 * a second row of the same person and day is left out.
 */
export function bidOnTheClockLines(
  rows: ReadonlyArray<BidOnTheClockRow>,
  nameOf: (userId: string) => string | null | undefined,
  todayYmd: string,
): BidOnTheClockLine[] {
  const seen = new Set<string>()
  const out: BidOnTheClockLine[] = []
  for (const r of rows) {
    if (!r.userId || !/^\d{4}-\d{2}-\d{2}$/.test(r.workDate)) continue
    const key = `${r.userId}-${r.workDate}`
    if (seen.has(key)) continue
    seen.add(key)
    const kind: BidDayLabelKind = r.source === 'person' ? 'added' : (r.changes ?? 0) > 0 ? 'changed' : 'opened'
    const size = kind === 'added' ? '' : bidDayLabelSize(Math.max(0, r.seenSeconds ?? 0))
    const sameYear = r.workDate.slice(0, 4) === todayYmd.slice(0, 4)
    out.push({
      key,
      userId: r.userId,
      who: (nameOf(r.userId) ?? '').trim() || BID_ON_THE_CLOCK_NAMELESS,
      workDate: r.workDate,
      day: sameYear ? formatWorkDateYmdWeekdayShortFriendly(r.workDate) : formatWorkDateYmdFriendly(r.workDate),
      kind,
      did: bidDayDidWord(kind, r.tabs ?? []),
      size: size ? `${size} seen` : '',
    })
  }
  return out.sort((a, b) => (a.workDate === b.workDate ? a.who.localeCompare(b.who) : a.workDate < b.workDate ? 1 : -1))
}

/** The count under the chip's list: '1 day kept', '4 days kept by 2 people'. */
export function bidOnTheClockCountWords(lines: ReadonlyArray<Pick<BidOnTheClockLine, 'userId'>>): string {
  const n = lines.length
  const people = new Set(lines.map((l) => l.userId)).size
  const days = `${n.toLocaleString('en-US')} ${n === 1 ? 'day' : 'days'} kept`
  return people > 1 ? `${days} by ${people} people` : days
}
