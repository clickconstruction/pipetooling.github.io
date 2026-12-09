/**
 * The days a change's words name (punch list #494, PR 1). Plain `YYYY-MM-DD` arithmetic with no time zone: the caller
 * hands in today as the app's zone has it, and every day here is a calendar day, never an instant. Pure, with no
 * import, so the edge can copy it beside the two kernels that read it.
 */

const YMD = /^(\d{4})-(\d{2})-(\d{2})$/
const DAY_MS = 86_400_000
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const

/** The day as a count of days, or null when the text is not a real calendar day. */
function dayNumber(ymd: string | null | undefined): number | null {
  const m = YMD.exec((ymd ?? '').trim())
  if (!m) return null
  const y = Number(m[1])
  const mo = Number(m[2])
  const d = Number(m[3])
  const ms = Date.UTC(y, mo - 1, d)
  const back = new Date(ms)
  if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d) return null
  return Math.round(ms / DAY_MS)
}

function ymdOf(day: number): string {
  return new Date(day * DAY_MS).toISOString().slice(0, 10)
}

/** True for a real calendar day written `YYYY-MM-DD`. */
export function isYmd(ymd: string | null | undefined): ymd is string {
  return dayNumber(ymd) != null
}

/** Whole days from one day to another, negative when `to` is earlier; null when either is not a day. */
export function daysFrom(from: string | null | undefined, to: string | null | undefined): number | null {
  const a = dayNumber(from)
  const b = dayNumber(to)
  return a == null || b == null ? null : b - a
}

/**
 * The week a day falls in, Monday to Sunday, the week `helper_on_job` reads in the database (v2.5526). Null when the
 * day is not one.
 */
export function weekOf(ymd: string | null | undefined): { firstDay: string; lastDay: string } | null {
  const day = dayNumber(ymd)
  if (day == null) return null
  const dow = new Date(day * DAY_MS).getUTCDay()
  const monday = day - ((dow + 6) % 7)
  return { firstDay: ymdOf(monday), lastDay: ymdOf(monday + 6) }
}

/** "Friday" for a day; null when it is not one. */
export function weekdayName(ymd: string | null | undefined): string | null {
  const day = dayNumber(ymd)
  return day == null ? null : WEEKDAYS[new Date(day * DAY_MS).getUTCDay()]!
}

/**
 * The day as a person says it from today: *today*, *tomorrow*, the weekday's name inside the next six days, and
 * *Mon, Dec 14* past that or behind today, where a bare weekday would name the wrong week. Null when either is not a
 * day.
 */
export function dayWord(ymd: string | null | undefined, todayYmd: string | null | undefined): string | null {
  const gap = daysFrom(todayYmd, ymd)
  const day = dayNumber(ymd)
  if (gap == null || day == null) return null
  if (gap === 0) return 'today'
  if (gap === 1) return 'tomorrow'
  const date = new Date(day * DAY_MS)
  const weekday = WEEKDAYS[date.getUTCDay()]!
  if (gap > 1 && gap <= 6) return weekday
  return `${weekday.slice(0, 3)}, ${MONTHS[date.getUTCMonth()]!} ${date.getUTCDate()}`
}
