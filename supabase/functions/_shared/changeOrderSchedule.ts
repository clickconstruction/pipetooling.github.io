/**
 * Lives under `_shared` beside `changeOrderBridge.ts`, which reads it, so the dev seat's `plan_change_order` reads the
 * same rules by path (v2.9502); the app reads it through `src/lib/bidDocuments/changeOrderSchedule.ts`, which exports it again.
 *
 * The two facts of a change order's effect on time, kept apart from the story around them: how
 * many days it adds or takes off, and the completion date after it. The form used to hold the
 * schedule as one box of free text, with a checklist beside it asking for exactly these two.
 * They are typed once, drawn as values, and printed as their own lines above the narrative.
 *
 * Pure. The form keeps what was typed as strings, and this file reads them.
 */

export type ChangeOrderScheduleInput = {
  /** Whole days as typed: 14 adds, -3 takes off, 0 is no change, blank is not stated. */
  scheduleDays?: string
  /** The completion date after this change, as YYYY-MM-DD, or blank. */
  revisedCompletionDate?: string
  /** The narrative: why the time changes. */
  impactOnSchedule: string
}

/** Keep digits and a leading minus while the days are typed. */
export function sanitizeScheduleDaysTyping(raw: string): string {
  let out = ''
  for (const c of raw.replace(/−/g, '-')) {
    if (c >= '0' && c <= '9') out += c
    else if (c === '-' && out === '') out = '-'
  }
  return out
}

/** The typed days as a whole number, or null while nothing readable is typed. */
export function scheduleDaysTyped(raw: string | undefined): number | null {
  const t = sanitizeScheduleDaysTyping(raw ?? '')
  if (t === '' || t === '-') return null
  const n = Number(t)
  return Number.isInteger(n) ? n : null
}

/** The days as words: "14 days added", "1 day removed", "No change". */
export function scheduleDaysWords(days: number): string {
  if (days === 0) return 'No change'
  const count = Math.abs(days)
  return `${count} ${count === 1 ? 'day' : 'days'} ${days > 0 ? 'added' : 'removed'}`
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** A YYYY-MM-DD day as "January 15, 2027", read as written with no time zone, or null when it is not a real day. */
export function formatLongDate(ymd: string | undefined): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((ymd ?? '').trim())
  if (!m) return null
  const year = Number(m[1])
  const month = Number(m[2])
  const day = Number(m[3])
  if (month < 1 || month > 12 || day < 1) return null
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate()
  if (day > daysInMonth) return null
  return `${MONTHS[month - 1]} ${day}, ${year}`
}

export type ScheduleFact = { label: string; value: string }

/** The stated facts, in the order they print: the change in time, then the date after it. */
export function scheduleFacts(input: ChangeOrderScheduleInput): ScheduleFact[] {
  const facts: ScheduleFact[] = []
  const days = scheduleDaysTyped(input.scheduleDays)
  if (days !== null) facts.push({ label: 'Change in contract time', value: scheduleDaysWords(days) })
  const date = formatLongDate(input.revisedCompletionDate)
  if (date !== null) facts.push({ label: 'Revised completion date', value: date })
  return facts
}

/** The schedule section as plain text: the facts a line each, then the narrative. '' when nothing is stated. */
export function scheduleSectionText(input: ChangeOrderScheduleInput): string {
  const facts = scheduleFacts(input).map((f) => `${f.label}: ${f.value}`)
  const narrative = input.impactOnSchedule.trim()
  return [facts.join('\n'), narrative].filter(Boolean).join('\n\n')
}
