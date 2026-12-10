/**
 * Miles on a contractor's pay stub (punch list #500): the week's report, as rules.
 *
 * A contractor says once a week how many miles they drove for the company, or that they drove none. The answer is a
 * record, printed on their pay stub. It is never part of pay, and it carries no rate and no dollar worth.
 *
 * - The week is the pay week, Sunday to Saturday. A report is kept under its Sunday (`contractor_mile_reports`).
 * - The portal asks for the pay week just ended, and the answer can be changed until that week's stub is made.
 * - The contractor types the miles. The app counts none for them: a trip keeps days, and no distance.
 * - The contractors asked are the ones on the pay roster, since the stub is the paper the miles print on.
 * - A stub over more than one week adds its weeks.
 *
 * Pure, and it imports nothing, so the portal's function can read the same rules.
 */

/** A report as the table keeps it. Zero miles is the answer *No miles this week*. */
export type MileReport = { person_id: string; week_start: string; miles: number; reported_day: string }

/** The most miles a week's report takes. The table's own check holds the same number. */
export const MILES_A_WEEK_MAX = 9999

const YMD = /^(\d{4})-(\d{2})-(\d{2})$/

function utcOf(ymd: string): Date | null {
  const m = YMD.exec(ymd)
  if (!m) return null
  const date = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])))
  return date.toISOString().slice(0, 10) === ymd ? date : null
}

function addDays(ymd: string, days: number): string {
  const date = utcOf(ymd)
  if (!date) return ymd
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

/** The Sunday a day's pay week starts on. A day that is not a day comes back null. */
export function mileWeekStartOf(ymd: string): string | null {
  const date = utcOf(ymd)
  return date ? addDays(ymd, -date.getUTCDay()) : null
}

/** A pay week's last day, its Saturday. */
export function mileWeekEndOf(weekStart: string): string {
  return addDays(weekStart, 6)
}

/** The week the portal asks for today: the pay week just ended. Its report is the one the next stub prints. */
export function mileWeekAsked(todayYmd: string): { weekStart: string; weekEnd: string } | null {
  const thisWeek = mileWeekStartOf(todayYmd)
  if (!thisWeek) return null
  const weekStart = addDays(thisWeek, -7)
  return { weekStart, weekEnd: mileWeekEndOf(weekStart) }
}

export const MILE_REPORT_REFUSALS = {
  blank: 'Type the miles you drove for us this week.',
  notWhole: 'Type the miles as a whole number, like 212.',
  zero: 'For a week with no miles, press No miles this week.',
  tooMany: `A week takes at most ${MILES_A_WEEK_MAX.toLocaleString('en-US')} miles. Call the office about a longer week.`,
  changed: 'This week’s pay stub is made, so its miles can no longer be changed. Call the office about a mistake.',
  notAsked: 'Miles are asked of a contractor who gets a pay stub from us.',
  wrongWeek: 'Miles are reported for the pay week just ended.',
} as const

/** What a contractor typed in the miles box, as whole miles. A comma in *1,204* is theirs to type. */
export function parseMilesTyped(text: string): { ok: true; miles: number } | { ok: false; reason: string } {
  const typed = text.trim().replace(/,/g, '')
  if (typed === '') return { ok: false, reason: MILE_REPORT_REFUSALS.blank }
  if (!/^\d+$/.test(typed)) return { ok: false, reason: MILE_REPORT_REFUSALS.notWhole }
  const miles = Number(typed)
  if (miles === 0) return { ok: false, reason: MILE_REPORT_REFUSALS.zero }
  if (miles > MILES_A_WEEK_MAX) return { ok: false, reason: MILE_REPORT_REFUSALS.tooMany }
  return { ok: true, miles }
}

/** A stub's period, as `pay_stubs` keeps it. */
export type StubPeriod = { period_start: string; period_end: string }

/**
 * The pay weeks a stub prints: every week whose Saturday falls inside the stub's period. A stub that ends before its
 * week does, as a last stub can, prints the week its last day sits in. So a week is printed by one stub.
 */
export function mileWeeksOfStub(period: StubPeriod): string[] {
  const first = mileWeekStartOf(period.period_start)
  const last = mileWeekStartOf(period.period_end)
  if (!first || !last || period.period_end < period.period_start) return []
  const weeks: string[] = []
  for (let week = first; week <= last; week = addDays(week, 7)) {
    if (mileWeekEndOf(week) <= period.period_end) weeks.push(week)
  }
  return weeks.length > 0 ? weeks : [last]
}

/** Whether a week's stub is made: a stub of the person's whose period prints that week. */
export function mileWeekHasStub(weekStart: string, stubs: readonly StubPeriod[]): boolean {
  return stubs.some((stub) => mileWeeksOfStub(stub).includes(weekStart))
}

/**
 * Whether the portal takes an answer for a week from this contractor, and why not. `stubs` are the person's own.
 * A first answer and a changed one go by the same rule.
 */
export function mileReportOpen(input: { asked: boolean; weekStart: string; todayYmd: string; stubs: readonly StubPeriod[] }): { ok: true } | { ok: false; reason: string } {
  if (!input.asked) return { ok: false, reason: MILE_REPORT_REFUSALS.notAsked }
  if (mileWeekAsked(input.todayYmd)?.weekStart !== input.weekStart) return { ok: false, reason: MILE_REPORT_REFUSALS.wrongWeek }
  if (mileWeekHasStub(input.weekStart, input.stubs)) return { ok: false, reason: MILE_REPORT_REFUSALS.changed }
  return { ok: true }
}

/**
 * Who the portal asks: a sub who is on the pay roster and has not left. The stub is the paper the miles print on, so
 * a sub paid by the job, with no stub, is not asked. An employee in a company vehicle reports none.
 */
export function isAskedForMiles(person: { kind?: string | null; archived_at?: string | null } | null | undefined, onPayRoster: boolean): boolean {
  return person?.kind === 'sub' && !person.archived_at && onPayRoster
}

/** What a stub says of miles: nobody answered, or the miles reported over its weeks and the last day one was given. */
export type StubMiles = { state: 'none-reported' } | { state: 'reported'; miles: number; reportedDay: string; weeks: number; weeksNotReported: number }

/**
 * The miles a stub prints, from the person's reports. A stub over more than one week adds its weeks, and says how
 * many of them nobody answered for. A report of zero is an answer: the stub then prints zero miles, reported.
 */
export function milesForStub(reports: readonly MileReport[], period: StubPeriod): StubMiles {
  const weeks = mileWeeksOfStub(period)
  const mine = reports.filter((r) => weeks.includes(r.week_start))
  if (mine.length === 0) return { state: 'none-reported' }
  const answered = new Set(mine.map((r) => r.week_start))
  return {
    state: 'reported',
    miles: mine.reduce((sum, r) => sum + (Number.isFinite(r.miles) ? r.miles : 0), 0),
    reportedDay: mine.reduce((latest, r) => (r.reported_day > latest ? r.reported_day : latest), ''),
    weeks: weeks.length,
    weeksNotReported: weeks.filter((w) => !answered.has(w)).length,
  }
}

/** The contractors asked who gave no answer for the week, in the order given. It informs, and holds nothing. */
export function contractorsNotReported<T extends { person_id: string }>(asked: readonly T[], reports: readonly MileReport[], weekStart: string): T[] {
  const answered = new Set(reports.filter((r) => r.week_start === weekStart).map((r) => r.person_id))
  return asked.filter((person) => !answered.has(person.person_id))
}
