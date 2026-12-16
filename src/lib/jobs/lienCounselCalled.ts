/**
 * The day counsel was called about a lien in place, and who called (v2.9207, punch list #472 step 8; the owner's pick
 * of 2026-12-02, *Yes, every pick*: the day and the caller, kept on the lien, after which the row leaves the list).
 *
 * A filed lien that nobody has paid must be sued on within its suit day or it lapses. From ninety days before that day
 * (`LIEN_SUIT_COUNSEL_LEAD_DAYS`) To do carries a row for the lien, **Call counsel ›**, until someone records the
 * call. The record is a fact a person states. The app counts the days and does not judge the law.
 *
 * The call lives in the `fields` the affidavit row already saves (`job_lien_filings`, kind `affidavit`), beside a
 * payoff's two facts (`lienPayoffFields.ts`) and a lapsed lien's answer (`lienLapsedAnswer.ts`). No migration.
 *
 * Pure; tested beside it. The write is `lienCounselCalledIo.ts`, the reader `lienInPlace.ts`, the window
 * `LienCounselWindow.tsx`.
 */
import { formatYmdMonthDay } from './billedExpectedPay'

/** The call as the row keeps it: the day counsel was called, who recorded it and when. */
export type CounselCalled = { ymd: string; by: string; name: string; at: string }

export const COUNSEL_CALLED_FIELD = 'counselCalled'

const isYmd = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s)

const asObject = (fields: unknown): Record<string, unknown> => (fields && typeof fields === 'object' && !Array.isArray(fields) ? { ...(fields as Record<string, unknown>) } : {})

/** The call off an affidavit row's `fields`, or null when the row holds none or a broken one. */
export function readCounselCalled(fields: unknown): CounselCalled | null {
  const raw = asObject(fields)[COUNSEL_CALLED_FIELD]
  if (!raw || typeof raw !== 'object') return null
  const c = raw as Record<string, unknown>
  if (!isYmd(c.ymd)) return null
  return { ymd: c.ymd, by: typeof c.by === 'string' ? c.by : '', name: typeof c.name === 'string' ? c.name.trim() : '', at: typeof c.at === 'string' ? c.at : '' }
}

/** The row's `fields` with the call in it, or taken off with null, and every other field kept. */
export function counselCalledPatch(fields: unknown, call: CounselCalled | null): Record<string, unknown> {
  const out = asObject(fields)
  if (call) out[COUNSEL_CALLED_FIELD] = { ymd: call.ymd, by: call.by, name: call.name, at: call.at }
  else delete out[COUNSEL_CALLED_FIELD]
  return out
}

/** A call as the press makes it: the day typed, who pressed and when. */
export function counselCalledNow(ymd: string, who: { id: string; name: string }, atIso: string): CounselCalled {
  return { ymd, by: who.id, name: who.name.trim(), at: atIso }
}

/** Why the day typed cannot be kept, or null when it can: a day is needed, and it cannot be after today. */
export function counselDayProblem(ymd: string, todayYmd: string): string | null {
  if (!isYmd(ymd)) return 'Pick the day counsel was called.'
  if (ymd > todayYmd) return 'That day has not come yet. Pick the day counsel was called.'
  return null
}

const dayWithYear = (ymd: string, todayYmd: string): string => {
  const year = ymd.slice(0, 4)
  return year && year !== todayYmd.slice(0, 4) ? `${formatYmdMonthDay(ymd)}, ${year}` : formatYmdMonthDay(ymd)
}

/** The To do row's press. A door: it opens the window where the call is recorded. */
export const COUNSEL_ROW_PRESS = 'Call counsel ›'
/** The row's few words, after the Board's bin name. */
export const COUNSEL_ROW_DETAIL = 'counsel not called'
export const COUNSEL_ROW_SUB = 'Lien in place · counsel has not been called'

/** What the line under *Lien in place* adds once a call is on record: *called on 1*. '' with none. */
export function counselCalledFoot(n: number): string {
  return n > 0 ? `called on ${n}` : ''
}

export type CounselWindowFacts = { jobNumber: string; jobName: string; suitYmd: string; daysLeft: number; todayYmd: string }

export type CounselWindow = {
  title: string
  /** "1203 · ZZ Test Oak St". */
  sub: string
  /** What the row is about, one sentence each. */
  lines: string[]
  note: string
  dayLabel: string
  /** The press, naming its act. */
  press: string
  kept: string
}

export const COUNSEL_NOTE = 'The app counts the days and does not judge the law. Recording a call files nothing. The row leaves To do once the call is on record.'

/** Everything the window says about one lien counsel is due on. */
export function buildCounselWindow(f: CounselWindowFacts): CounselWindow {
  const number = f.jobNumber || '—'
  const left = f.daysLeft === 0 ? 'That is today.' : `That is ${f.daysLeft} ${f.daysLeft === 1 ? 'day' : 'days'} away.`
  return {
    title: 'Call counsel',
    sub: [number, f.jobName.trim()].filter(Boolean).join(' · '),
    lines: [`The last day to file suit on this lien is ${dayWithYear(f.suitYmd, f.todayYmd)}. ${left}`, 'The lien is still owed. Counsel files the suit, so counsel needs the time to do it.'],
    note: COUNSEL_NOTE,
    dayLabel: 'The day counsel was called',
    press: `Record the call on ${number}`,
    kept: 'Your name is kept on the lien with the day.',
  }
}

/** The toast after a call is kept. */
export function counselCalledToast(number: string, ymd: string, todayYmd: string): string {
  return `Recorded on ${number || 'the lien'}: counsel was called ${dayWithYear(ymd, todayYmd)}.`
}

/**
 * The way back for a recorded call (v2.9271, punch list #472 step 8's rule; the owner's word of 2026-12-03). The line
 * under *Lien in place* ends in a door while a call is on record. It opens a list of those liens, each with **Take
 * the call back**. Taking it back writes the lien's `fields` without the call, so the lien is back in To do.
 */
export const COUNSEL_CALLED_DOOR = 'Show ›'
export const COUNSEL_CALLED_TITLE = 'Counsel was called'
export const COUNSEL_CALLED_SUB = 'Liens in place with a call to counsel on record.'
export const COUNSEL_TAKE_BACK = 'Take the call back'
export const COUNSEL_CALLED_NOTE = 'Taking a call back files nothing. The lien goes back to To do with Call counsel.'
export const COUNSEL_CALLED_NONE = 'Nothing waiting on a call to take back.'
export const COUNSEL_CALLED_OFFICE_ONLY = 'The office can take a call back.'

/** One lien on that list: its job, and *Called Dec 1. Alex Rivera recorded it.* */
export type CounselCalledRow = { affidavitId: string; job: string; say: string }

export function counselCalledRow(lien: { affidavitId: string; jobNumber: string; jobName: string; call: CounselCalled }, todayYmd: string): CounselCalledRow {
  const who = lien.call.name.trim()
  return {
    affidavitId: lien.affidavitId,
    job: [lien.jobNumber, lien.jobName.trim()].filter(Boolean).join(' · '),
    say: `Called ${dayWithYear(lien.call.ymd, todayYmd)}.${who ? ` ${who} recorded it.` : ''}`,
  }
}

/** The toast after a call is taken back. */
export function counselTakeBackToast(number: string): string {
  return `The call to counsel is off ${number || 'the lien'}. It is back in To do.`
}
