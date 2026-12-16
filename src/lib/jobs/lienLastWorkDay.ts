/**
 * The last day of work on a job, for the lien clocks (v2.4676, the owner's ask): a billed job
 * with no approved clock hours was dated from the day it was created (from its bill since v2.7224), and the office remembers
 * the real day but will not touch hours already paid. The day lives on the job
 * (`jobs_ledger.lien_last_work_on`, with who set it, when and why); the four lien readers take
 * its month. Pure: where the day comes from, the words for it, what a typed day may be, and
 * the patch that saves it. Clock sessions are never touched.
 */
import { formatYmdMonthDay } from './billedExpectedPay'
import { calendarYmdInAppTzFromIso } from '../../utils/dateUtils'
import { lienBillMonths, type LienBill } from './lienBillMonths'

export type LienLastWorkSource = 'hand' | 'hours' | 'bill' | 'created'

export type LienLastWorkJob = {
  created_at?: string | null
  /** 'YYYY-MM-DD' — the last approved clock day, as the ledger keeps it. */
  last_work_date?: string | null
  lien_last_work_on?: string | null
  lien_last_work_note?: string | null
  lien_last_work_set_at?: string | null
  lien_last_work_set_by?: string | null
  /** The job's bills, when the caller holds them (v2.7224): with no hand day and no hours, the latest sent, unpaid bill's day stands in before the creation day. */
  invoices?: ReadonlyArray<LienBill> | null
}

export type LienLastWorkDay = {
  /** 'YYYY-MM-DD', or null when the job has no day at all. */
  day: string | null
  source: LienLastWorkSource
  /** "set by hand" · "from clock hours" · "from the bill" · "from the job's creation" */
  sourceWords: string
  note: string
  setAt: string | null
  setBy: string | null
}

/** The line under a month, and on the timeline's LAST WORK node, when the day was typed (one wording). */
export const LAST_DAY_SET_BY_HAND_WORDS = 'last day set by hand'

const SOURCE_WORDS: Record<LienLastWorkSource, string> = { hand: 'set by hand', hours: 'from clock hours', bill: 'from the bill', created: "from the job's creation" }

export function lienLastWorkDay(job: LienLastWorkJob | null | undefined): LienLastWorkDay {
  const hand = (job?.lien_last_work_on ?? '').slice(0, 10)
  if (hand) return { day: hand, source: 'hand', sourceWords: SOURCE_WORDS.hand, note: (job?.lien_last_work_note ?? '').trim(), setAt: job?.lien_last_work_set_at ?? null, setBy: job?.lien_last_work_set_by ?? null }
  const hours = (job?.last_work_date ?? '').slice(0, 10)
  if (hours) return { day: hours, source: 'hours', sourceWords: SOURCE_WORDS.hours, note: '', setAt: null, setBy: null }
  const billed = lienBillMonths(job?.invoices).lastDay
  if (billed) return { day: billed, source: 'bill', sourceWords: SOURCE_WORDS.bill, note: '', setAt: null, setBy: null }
  const created = job?.created_at ? calendarYmdInAppTzFromIso(job.created_at) : ''
  return { day: created || null, source: 'created', sourceWords: created ? SOURCE_WORDS.created : 'no day yet', note: '', setAt: null, setBy: null }
}

/**
 * The months on a job's lien clock (v2.7193, punch list #335, row 1). The owner's reading of 2026-11-13, to the question
 * *which last day of work counts*: **the day set by hand**. A day set by hand is the last day of work. Its month is the
 * last month on the clock, months with approved hours before it stay, and months with approved hours after it are off
 * the clock: they move no notice, no affidavit and no year to sue. Until then two readers took the later of the two
 * (the Lien window and the affidavit's work period), and four SQL readers did, so one job read *Lien gone* on its
 * billed row and *File the affidavit, 95 days* in its window.
 *
 * Every reader takes its months from here, or from SQL that follows the same rule (migration
 * `lien_hand_day_counts`): the billed row's clock (`buildLienPayRunway`, which read it this way since v2.4830), the
 * Lien window (`lienWindowLastMonth`), the affidavit's work period (`lienWorkSpan`) and the window that previews a
 * typed day (`lienLastWorkMonthsFor`). Pure.
 */
export type LienClockMonths = {
  /** 'YYYY-MM', oldest first: every month the clock counts. */
  months: string[]
  /** The last of them; '' when the job has no month at all. */
  lastMonth: string
  /** The last month is the month of a day set by hand. */
  byHand: boolean
  /** Months with approved hours after the hand day's month, oldest first: off the clock, and said wherever the last day shows. */
  hoursAfter: string[]
}

const CLOCK_MONTH = /^\d{4}-\d{2}$/

export function lienClockMonths(sessionMonths: ReadonlyArray<string | null | undefined>, handDay: string | null | undefined): LienClockMonths {
  const worked = [...new Set(sessionMonths.map((m) => (m ?? '').slice(0, 7)).filter((m) => CLOCK_MONTH.test(m)))].sort()
  const hand = (handDay ?? '').slice(0, 10)
  const handMonth = plausible(hand) ? hand.slice(0, 7) : ''
  if (!handMonth) return { months: worked, lastMonth: worked[worked.length - 1] ?? '', byHand: false, hoursAfter: [] }
  const months = worked.filter((m) => m < handMonth)
  months.push(handMonth)
  return { months, lastMonth: handMonth, byHand: true, hoursAfter: worked.filter((m) => m > handMonth) }
}

/**
 * Approved hours after a day set by hand (v2.7193, punch list #335, row 1): the last approved clock day, when it is later than
 * the hand day; '' when there is no hand day or no later hours. The hand day still counts. This is only so the screen
 * that shows the last day can say the later hours are there and do not move it.
 */
export function lienHoursAfterHandDay(job: Pick<LienLastWorkJob, 'last_work_date' | 'lien_last_work_on'> | null | undefined): string {
  const hand = (job?.lien_last_work_on ?? '').slice(0, 10)
  const hours = (job?.last_work_date ?? '').slice(0, 10)
  return plausible(hand) && plausible(hours) && hours > hand ? hours : ''
}

/** The line a screen prints beside a hand day that later hours follow: "Hours were approved after it, through Oct 20. They do not move it." */
export function lienHoursAfterHandDayWords(laterHoursDay: string): string {
  return laterHoursDay ? `Hours were approved after it, through ${formatYmdMonthDay(laterHoursDay)}. They do not move it.` : ''
}

/** The timeline's LAST WORK node when later hours follow the hand day: the fact in the node's own short form. */
export const LAST_DAY_BY_HAND_LATER_HOURS_WORDS = 'last day set by hand · later hours do not move it'

function plausible(day: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(Date.parse(day)) && new Date(day).toISOString().startsWith(day + 'T')
}

/**
 * Why a typed day cannot be saved, or null when it can. The day has to be a real day that has happened. Until
 * v2.7447 a day earlier than the clock hours was refused too. The owner's call of 2026-11-14 (punch list #335) took
 * that rule away: a day set by hand is the last day of work, hours approved after it do not move it, so the office
 * may type or correct an earlier one. The window that saves it says what the earlier day takes off the clock and
 * asks for a second look where that is a lot (`lienLastWorkPreview`).
 */
export function lienLastWorkDayProblem(day: string, todayYmd: string): string | null {
  if (!plausible(day)) return 'Pick a day.'
  if (day > todayYmd) return 'The last day of work cannot be after today.'
  return null
}

export type LienLastWorkPatch = { lien_last_work_on: string | null; lien_last_work_note: string; lien_last_work_set_at: string | null; lien_last_work_set_by: string | null }

/** The columns a save writes: the day, the reason, who and when. */
export function lienLastWorkDayPatch(day: string, note: string, userId: string | null, nowIso: string): LienLastWorkPatch {
  return { lien_last_work_on: day, lien_last_work_note: note.trim(), lien_last_work_set_at: nowIso, lien_last_work_set_by: userId }
}

/** Back to the clock hours (or the creation day): every hand-set column cleared. */
export const LIEN_LAST_WORK_CLEAR: LienLastWorkPatch = { lien_last_work_on: null, lien_last_work_note: '', lien_last_work_set_at: null, lien_last_work_set_by: null }

/** "set by hand · Robert · Oct 6" — the chip's words with who and when, when known. */
export function lienLastWorkSourceLine(d: LienLastWorkDay, setByName?: string | null): string {
  if (d.source !== 'hand') return d.sourceWords
  const who = (setByName ?? '').trim()
  const when = d.setAt ? formatYmdMonthDay(calendarYmdInAppTzFromIso(d.setAt)) : ''
  return [d.sourceWords, who, when].filter(Boolean).join(' · ')
}
