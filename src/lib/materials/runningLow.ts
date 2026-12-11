/**
 * Materials on site: what is running low (punch list #503, PR 1).
 *
 * The ledger says what is in every cage and box. It never said what is about to run out: six elbows may be plenty or
 * nearly none. Nobody sets a low mark, because a site holds hundreds of parts and a mark set in framing is wrong by
 * trim (the owner's picks of 2026-12-08). So the app reads how fast the site used each part in the last two weeks,
 * which the ledger already keeps, and works out the days left at that pace.
 *
 *   * **Use is the Used press alone.** Taken, Can't find, Damaged and Returned lower what is on hand. They are not
 *     the pace of the work, so they never make a pace.
 *   * **The pace is the fortnight's use over fourteen days**, on every part. A part delivered this week reads slower
 *     than it is for its first two weeks. That errs to silence, never to a false alarm.
 *   * **Too little use is no pace.** A part with fewer than `MIN_USED_ROWS` Used rows in the window says so and is
 *     never called low on a guess.
 *   * **Low is under a week left** (`LOW_UNDER_DAYS`, the one Settings number), or at the office's own mark on a part
 *     the pace gets wrong. A mark is never asked for.
 *   * **The count to ask for covers two more weeks at the pace.** It is not less what is on hand: three a week asks
 *     for six.
 *
 * Pure: the rows and now are handed in, and nothing here reads or writes. The site's screen (`SiteMaterialsView.tsx`),
 * the Tally's On site tab (`TallyRunningLow.tsx`) and the Job Mode card (`runningLowDoor.ts`) draw it over the rows
 * `sitePartRows` makes, each with the office's marks (`lowMark.ts`).
 */
import { val } from '../valuesInPlace'
import { compareLabels, type Movement } from './onSite'
import { rollKey, type SitePartRow } from './siteRollup'

/** The pace is read from this many days back. */
export const PACE_WINDOW_DAYS = 14
/** A part is low under this many days left, until Settings says another number. */
export const LOW_UNDER_DAYS = 7
/** The count to ask for covers this many days at the pace. */
export const ORDER_COVER_DAYS = 14
/** A part needs this many Used rows in the window to have a pace. */
export const MIN_USED_ROWS = 2
/** The Settings number is held between these. */
export const LOW_DAYS_MIN = 1
export const LOW_DAYS_MAX = 60

const DAY_MS = 86_400_000

/** What the site used of one part in the window, with the name its newest Used row was pressed under. */
export type PartUse = {
  /** Pieces used in the window. */
  used: number
  /** Used rows in the window. One press is one row. */
  rows: number
  name: string
  partId: string | null
  manufacturer: string | null
  lastUsedAt: string
}

/**
 * What each part used in the window, keyed as By part keys a row (`rollKey`, then `canon` for the names a person
 * joined on the site's screen). Hand in the movements of every job of the site. A row stamped after `now` by a phone
 * whose clock runs fast is still use.
 */
export function useByRow(movements: ReadonlyArray<Movement>, now: Date, canon: (key: string) => string = (key) => key, windowDays: number = PACE_WINDOW_DAYS): Map<string, PartUse> {
  const from = now.getTime() - windowDays * DAY_MS
  const out = new Map<string, PartUse>()
  for (const m of movements) {
    if (m.reason !== 'used' || !(m.quantity > 0)) continue
    const at = new Date(m.at).getTime()
    if (!(at > from)) continue
    const key = canon(rollKey(m))
    const cur = out.get(key)
    if (!cur) {
      out.set(key, { used: m.quantity, rows: 1, name: m.partName, partId: m.partId, manufacturer: m.manufacturer, lastUsedAt: m.at })
      continue
    }
    cur.used += m.quantity
    cur.rows += 1
    if (m.partId && !cur.partId) cur.partId = m.partId
    if (m.manufacturer && !cur.manufacturer) cur.manufacturer = m.manufacturer
    if (m.at > cur.lastUsedAt) {
      cur.lastUsedAt = m.at
      cur.name = m.partName
    }
  }
  return out
}

/**
 * False when the ledger read came back full and its oldest row is younger than the window: some of the fortnight's
 * use was not read, so every pace is a floor. The store reads the newest rows first (`MOVEMENTS_LIMIT`).
 */
export function paceWindowWhole(movements: ReadonlyArray<Pick<Movement, 'at'>>, capped: boolean, now: Date, windowDays: number = PACE_WINDOW_DAYS): boolean {
  if (!capped) return true
  const from = now.getTime() - windowDays * DAY_MS
  let oldest = Infinity
  for (const m of movements) {
    const at = new Date(m.at).getTime()
    if (at < oldest) oldest = at
  }
  return oldest <= from
}

/** The ledger read's cap, the store's `MOVEMENTS_LIMIT`: a read this long came back full. */
export const LEDGER_READ_CAP = 5000

/** True when any part has enough Used rows to have a pace: with none, nothing can be low by one under any Settings number. */
export function anyPartPaced(use: ReadonlyMap<string, PartUse>): boolean {
  for (const u of use.values()) if (u.rows >= MIN_USED_ROWS && u.used > 0) return true
  return false
}

/**
 * True when a part could be low at all: one has a pace, or the office marked one. With neither, nothing is low under
 * any Settings number, so a screen draws no section and reads nothing further.
 */
export function anyPartCouldBeLow(use: ReadonlyMap<string, PartUse>, marks: ReadonlyMap<string, number> | null | undefined): boolean {
  return anyPartPaced(use) || (marks?.size ?? 0) > 0
}

/** One part's reading: its pace, its days left, whether it is low and the count to ask for. */
export type PartPace = {
  /** What the ledger holds, never under none. */
  onHand: number
  /** Pieces used in the window. */
  used: number
  /** Pieces a day at the window's pace. Null with too little use to say. */
  perDay: number | null
  /** Whole days left at the pace, rounded down. Null with no pace. */
  daysLeft: number | null
  low: boolean
  /** What made it low: the pace, or the office's own mark. Null when it is not low. Low by both reads the pace. */
  lowBy: 'pace' | 'mark' | null
  /** The office's own mark on the part, when it carries one. */
  mark: number | null
  /** The count that covers two more weeks at the pace, rounded up. Null with no pace: the count is then the person's. */
  askFor: number | null
}

/** The Settings number as the kernel reads it: a whole number of days, held in its range, seven when none is set. */
export function lowDaysSetting(value: number | null | undefined): number {
  if (value == null || !Number.isFinite(value)) return LOW_UNDER_DAYS
  return Math.min(LOW_DAYS_MAX, Math.max(LOW_DAYS_MIN, Math.round(value)))
}

/**
 * One part's reading. `mark` is the office's own low mark on the part, a count: at or under it the part is low
 * whatever the pace says. The screens fill it from `marksByKey` (`lowMark.ts`).
 */
export function partPace(input: { onHand: number; used: number; usedRows: number; mark?: number | null; lowUnderDays?: number }): PartPace {
  const onHand = Math.max(0, input.onHand)
  const lowUnder = lowDaysSetting(input.lowUnderDays)
  const paced = input.usedRows >= MIN_USED_ROWS && input.used > 0
  const used = Math.max(0, input.used)
  const perDay = paced ? used / PACE_WINDOW_DAYS : null
  const daysLeft = paced ? Math.floor((onHand * PACE_WINDOW_DAYS) / used) : null
  // Whole-number arithmetic: 6.9 days is under a week, and no division rounds it to seven.
  const lowByPace = paced && onHand * PACE_WINDOW_DAYS < lowUnder * used
  const mark = input.mark != null && Number.isFinite(input.mark) && input.mark >= 0 ? input.mark : null
  const lowByMark = mark != null && onHand <= mark
  return {
    onHand,
    used,
    perDay,
    daysLeft,
    low: lowByPace || lowByMark,
    lowBy: lowByPace ? 'pace' : lowByMark ? 'mark' : null,
    mark,
    askFor: paced ? Math.max(1, Math.ceil((used * ORDER_COVER_DAYS) / PACE_WINDOW_DAYS)) : null,
  }
}

/** A part under Running low: its row on the site's screen when it has one, and its reading. */
export type RunningLowRow = PartPace & {
  key: string
  name: string
  partId: string | null
  manufacturer: string | null
  /** The By part row, with its boxes. Null for a part used down to none, which By part no longer lists. */
  row: SitePartRow | null
}

/**
 * The parts that need an order, soonest first. A part used down to none has no row on By part, so it comes from its
 * use and reads none left. A part low by its mark with no pace has no days to sort by and follows the rest, by name.
 * `marks` maps a row's key to the office's own mark.
 */
export function runningLowRows(input: { rows: ReadonlyArray<SitePartRow>; use: ReadonlyMap<string, PartUse>; marks?: ReadonlyMap<string, number>; lowUnderDays?: number }): RunningLowRow[] {
  const out: RunningLowRow[] = []
  const seen = new Set<string>()
  for (const row of input.rows) {
    seen.add(row.key)
    const u = input.use.get(row.key)
    const pace = partPace({ onHand: row.total, used: u?.used ?? 0, usedRows: u?.rows ?? 0, mark: input.marks?.get(row.key), lowUnderDays: input.lowUnderDays })
    if (pace.low) out.push({ ...pace, key: row.key, name: row.name, partId: row.partId, manufacturer: row.manufacturer, row })
  }
  for (const [key, u] of input.use) {
    if (seen.has(key)) continue
    const pace = partPace({ onHand: 0, used: u.used, usedRows: u.rows, mark: input.marks?.get(key), lowUnderDays: input.lowUnderDays })
    if (pace.low) out.push({ ...pace, key, name: u.name, partId: u.partId ?? (key.startsWith('id:') ? key.slice('id:'.length) : null), manufacturer: u.manufacturer, row: null })
  }
  // Days left before they are rounded, so two parts on the same whole day still sort by which runs out first. Cross
  // multiplied: on hand over use is compared with no division, so an equal pair is a tie and goes by name.
  const sooner = (a: RunningLowRow, b: RunningLowRow): number => {
    if (a.perDay == null || b.perDay == null) return (a.perDay == null ? 1 : 0) - (b.perDay == null ? 1 : 0)
    return a.onHand * b.used - b.onHand * a.used
  }
  return out.sort((a, b) => sooner(a, b) || compareLabels(a.name, b.name) || a.key.localeCompare(b.key))
}

// ---------- The words ----------

export const TOO_LITTLE_USE = 'too little use to say'
export const NONE_LEFT = 'none left'

/** *about 4 days left* · *under a day left* · *none left* · *too little use to say*. The days are a value. */
export function daysLeftWords(pace: Pick<PartPace, 'onHand' | 'daysLeft'>): string {
  if (pace.daysLeft == null) return TOO_LITTLE_USE
  if (pace.onHand <= 0) return NONE_LEFT
  if (pace.daysLeft < 1) return `under ${val('days', 'a day')} left`
  return `about ${val('days', `${pace.daysLeft.toLocaleString('en-US')} ${pace.daysLeft === 1 ? 'day' : 'days'}`)} left`
}

/** *at the office’s mark of 10*. The mark is a value. */
export function atMarkWords(mark: number): string {
  return `at the office’s mark of ${val('mark', mark.toLocaleString('en-US'))}`
}

/**
 * Why the part is listed, where the days sit on its row. A part low by its pace reads its days left. A part low by
 * the office's mark alone reads the mark: its days left, when it has a pace, are a week or more and would read as
 * no hurry. None on hand reads *none left* either way.
 */
export function lowWhyWords(pace: Pick<PartPace, 'onHand' | 'daysLeft' | 'lowBy' | 'mark'>): string {
  if (pace.lowBy !== 'mark' || pace.mark == null) return daysLeftWords(pace)
  return pace.onHand <= 0 ? NONE_LEFT : atMarkWords(pace.mark)
}

/** *3 used a week*, or *about 4 used a week* when the fortnight's use is odd. Empty with no pace. */
export function usedAWeekWords(pace: Pick<PartPace, 'used' | 'perDay'>): string {
  if (pace.perDay == null) return ''
  const fortnight = pace.used * 7
  const even = fortnight % PACE_WINDOW_DAYS === 0
  const count = Math.max(1, Math.round(fortnight / PACE_WINDOW_DAYS)).toLocaleString('en-US')
  return even ? `${val('pace', count)} used a week` : `about ${val('pace', count)} used a week`
}

// ---------- The site's screen (PR 2a) ----------

export const RUNNING_LOW = 'Running low'
/** Said under the list when the ledger read came back full inside the window (`paceWindowWhole`). */
export const PACE_IS_A_FLOOR = 'Part of the last two weeks was not read on this long ledger. A part may run out sooner than this says.'
/** Why a person who cannot change the Settings number reads it plain. */
export const LOW_DAYS_LOCKED_WHY = 'A dev sets how many days left count as low.'

/** The Settings number as the screen prints it: *7 days*. */
export function lowDaysText(days: number): string {
  return `${days.toLocaleString('en-US')} ${days === 1 ? 'day' : 'days'}`
}

/** Said after the section's rule when a part is listed by the office's mark alone. */
export const LOW_AT_MARK_RULE = 'A part at the office’s own mark is listed too.'
/** Said under the list when the marks could not be read: a marked part may be missing from it. */
export const MARKS_NOT_READ = 'The office’s low marks could not be read just now. This list goes by the pace alone.'

/** How many of the rows are listed by the office's mark alone. */
export function lowByMarkCount(rows: ReadonlyArray<Pick<PartPace, 'lowBy'>>): number {
  return rows.filter((r) => r.lowBy === 'mark').length
}

/**
 * The tile: how many parts are low, and under it what low means. `byMark` is how many of them are listed by the
 * office's mark alone, so the words under the count stay true of every part it counts.
 */
export function runningLowTile(count: number, lowUnderDays: number, byMark: number = 0): { big: string; small: string } {
  const days = lowDaysSetting(lowUnderDays)
  const span = days === 7 ? 'a week' : days === 1 ? 'a day' : lowDaysText(days)
  const small = byMark <= 0 ? `under ${span} left` : byMark >= count ? 'at the office’s mark' : `under ${span} left, or at the office’s mark`
  return { big: count.toLocaleString('en-US'), small }
}

/** The section's own rule, with the Settings number marked as its value: *Under 7 days left at the pace of the last two weeks.* */
export function runningLowRule(lowUnderDays: number): string {
  return `Under ${val('lowDays', lowDaysText(lowDaysSetting(lowUnderDays)))} left at the pace of the last two weeks.`
}

/** *2 on hand*. */
export function onHandWords(pace: Pick<PartPace, 'onHand'>): string {
  return `${val('onHand', pace.onHand.toLocaleString('en-US'))} on hand`
}

/** *6 covers two more weeks*. Empty with no pace: the count is then the person's. */
export function askForWords(pace: Pick<PartPace, 'askFor'>): string {
  return pace.askFor == null ? '' : `${val('ask', pace.askFor.toLocaleString('en-US'))} covers two more weeks`
}

/** The Settings number as typed: a whole number of days in its range, or why it cannot be kept. */
export function lowDaysCheck(draft: string): string | null {
  const n = Number(draft)
  if (draft.trim() === '' || !Number.isInteger(n)) return 'Type a whole number of days.'
  if (n < LOW_DAYS_MIN || n > LOW_DAYS_MAX) return `Type a number from ${LOW_DAYS_MIN} to ${LOW_DAYS_MAX}.`
  return null
}
