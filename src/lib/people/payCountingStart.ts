/**
 * The day pay is counted from (punch list #467). The firm began counting pay on one day. Hours worked before it
 * were paid outside the app, so they are not owed, and Settle up must not count them. The day lives in one
 * `app_settings` row (`pay_counting_start`, migration 20261201231000) and a dev or the controller sets it on the
 * page. No day, or an empty one, means count everything, which is how the app read before.
 *
 * The day sets aside HOURS only. A charge or a payment dated before it still counts: the owner said two loans from
 * before the day come off what is owed.
 *
 * Pure. The read and the save are in `src/hooks/usePayCountingStart.ts`.
 */

/** The `app_settings` key. */
export const PAY_COUNTING_START_KEY = 'pay_counting_start'

/** The setting's text as a real `YYYY-MM-DD` day, or null for "count everything". */
export function parsePayCountingStart(text: string | null | undefined): string | null {
  const t = (text ?? '').trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) return null
  const [y, m, d] = t.split('-').map(Number) as [number, number, number]
  const date = new Date(Date.UTC(y, m - 1, d))
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null
  return t
}

/** A worked day counts when there is no start day, or it falls on or after it. */
export function payDayCounts(workDate: string, start: string | null): boolean {
  return start == null || workDate >= start
}

/** A week counts when any of its days does: it ends on or after the start day. */
export function payWeekCounts(weekEnd: string, start: string | null): boolean {
  return start == null || weekEnd >= start
}

/** `Apr 1, 2026`. */
export function payCountingStartDayWords(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number)
  if (!y || !m || !d) return ymd
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
}

/** What the value reads as when no day is set. */
export const PAY_COUNTING_START_UNSET_WORDS = 'the first hour on file'

/** Why a typed day cannot be kept, or null. The start of the books is never ahead of today. */
export function payCountingStartCheck(draft: string, todayYmd: string): string | null {
  const t = draft.trim()
  if (t === '') return null
  if (parsePayCountingStart(t) == null) return 'That is not a day.'
  if (t > todayYmd) return 'The start day cannot be after today.'
  return null
}

export type SetAsideDay = { personName: string; workDate: string; hours: number }
export type SetAsideStub = { person_name: string; period_start: string; period_end: string }

/** Hours on no pay report that fall before a day: how many people, person-weeks, hours and dollars. */
export type SetAside = {
  people: number
  weeks: number
  hours: number
  /** Priced at each person's wage. A person with no wage on file adds hours and no dollars. */
  dollars: number
  /** True when some of the hours could not be priced. */
  unpriced: boolean
}

export const NOTHING_SET_ASIDE: SetAside = { people: 0, weeks: 0, hours: 0, dollars: 0, unpriced: false }

const round2 = (n: number) => Math.round(n * 100) / 100

/** The Sunday on or before a day (pay weeks run Sunday to Saturday). */
function weekStartSunday(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number)
  const date = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1))
  date.setUTCDate(date.getUTCDate() - date.getUTCDay())
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`
}

/**
 * The approved hours on no pay report that fall before `start`: what the day sets aside. With no day, nothing is.
 * `from` narrows it to the days on or after another day, which is how a change of the day is measured. A day
 * covered by a report is never set aside: a report that exists is counted whatever its week.
 */
export function hoursSetAside(args: {
  dayHours: readonly SetAsideDay[]
  payStubs: readonly SetAsideStub[]
  start: string | null
  from?: string | null
  wageForPerson: (name: string) => number | null
}): SetAside {
  if (args.start == null) return NOTHING_SET_ASIDE
  const stubsByPerson = new Map<string, SetAsideStub[]>()
  for (const s of args.payStubs) {
    const key = s.person_name.trim().toLowerCase()
    stubsByPerson.set(key, [...(stubsByPerson.get(key) ?? []), s])
  }
  const hoursByPersonWeek = new Map<string, { key: string; name: string; hours: number }>()
  for (const d of args.dayHours) {
    const hours = Number(d.hours)
    if (!Number.isFinite(hours) || hours <= 0) continue
    if (payDayCounts(d.workDate, args.start)) continue
    if (args.from != null && d.workDate < args.from) continue
    const name = d.personName.trim()
    if (!name) continue
    const key = name.toLowerCase()
    const covered = (stubsByPerson.get(key) ?? []).some((s) => d.workDate >= s.period_start && d.workDate <= s.period_end)
    if (covered) continue
    const pw = `${key}|${weekStartSunday(d.workDate)}`
    const cur = hoursByPersonWeek.get(pw) ?? { key, name, hours: 0 }
    cur.hours += hours
    hoursByPersonWeek.set(pw, cur)
  }
  const people = new Set<string>()
  let hours = 0
  let dollars = 0
  let unpriced = false
  for (const pw of hoursByPersonWeek.values()) {
    people.add(pw.key)
    hours += pw.hours
    const wage = args.wageForPerson(pw.name)
    if (wage != null && wage > 0) dollars += round2(pw.hours * wage)
    else unpriced = true
  }
  return { people: people.size, weeks: hoursByPersonWeek.size, hours: round2(hours), dollars: round2(dollars), unpriced }
}

const count = (n: number, one: string, many: string) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`
const usd = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const hoursWords = (h: number) => `${h.toLocaleString('en-US', { maximumFractionDigits: 2 })} h`

/** `3 people, 11 weeks, 402.6 h`. */
function asideCountWords(aside: SetAside): string {
  return `${count(aside.people, 'person', 'people')}, ${count(aside.weeks, 'week', 'weeks')}`
}

/** The quiet line under the table, or null when the day sets nothing aside. */
export function setAsideWords(aside: SetAside, start: string | null): string | null {
  if (start == null || aside.weeks === 0) return null
  return `Before ${payCountingStartDayWords(start)}: ${asideCountWords(aside)}, ${hoursWords(aside.hours)}. Not counted.`
}

/** One person's line: `Before Apr 1, 2026: 7 weeks, 281.21 h. Not counted.` Null when nothing of theirs is set aside. */
export function setAsideWeeksWords(aside: SetAside, start: string | null): string | null {
  if (start == null || aside.weeks === 0) return null
  return `Before ${payCountingStartDayWords(start)}: ${count(aside.weeks, 'week', 'weeks')}, ${hoursWords(aside.hours)}. Not counted.`
}

/**
 * The hours a change of the day moves: those on no report between the day in force and the typed one. Moving the
 * day earlier (or clearing it) brings them back. Moving it later sets them aside.
 */
export function payCountingStartChange(args: {
  dayHours: readonly SetAsideDay[]
  payStubs: readonly SetAsideStub[]
  now: string | null
  to: string | null
  wageForPerson: (name: string) => number | null
}): { direction: 'back' | 'aside' | 'none'; moved: SetAside } {
  if (args.now === args.to) return { direction: 'none', moved: NOTHING_SET_ASIDE }
  // No day counts everything, so it sorts before every real day.
  const earlier = args.now == null || (args.to != null && args.now < args.to) ? args.now : args.to
  const later = earlier === args.now ? args.to : args.now
  const moved = hoursSetAside({ dayHours: args.dayHours, payStubs: args.payStubs, start: later, from: earlier, wageForPerson: args.wageForPerson })
  if (moved.weeks === 0) return { direction: 'none', moved }
  return { direction: later === args.to ? 'aside' : 'back', moved }
}

/** What a change of the day does, said before it is kept. */
export function payCountingStartChangeWords(to: string | null, change: { direction: 'back' | 'aside' | 'none'; moved: SetAside }): string {
  const lead = to == null ? 'With no start day, every hour on file is counted. That' : `Moving the start to ${payCountingStartDayWords(to)}`
  if (change.direction === 'none') return to == null ? 'With no start day, every hour on file is counted. No hours on file fall before the day in force, so nothing changes.' : `${lead} changes nothing. No hours on file fall between the two days.`
  const m = change.moved
  const amount = m.dollars > 0.005 ? `about ${usd(m.dollars)}` : hoursWords(m.hours)
  const tail = m.unpriced && m.dollars > 0.005 ? ' Some of those hours have no wage on file, so the amount is short.' : ''
  return `${lead} ${change.direction === 'back' ? 'brings back' : 'sets aside'} ${asideCountWords(m)} and ${amount} of hours with no report.${tail}`
}
