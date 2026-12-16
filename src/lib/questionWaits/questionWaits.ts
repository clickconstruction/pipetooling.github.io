/**
 * How long a question waited (punch list #493, PR 1): the one kernel behind the reading.
 *
 * A question is a thing somebody asked of us and waited on: a customer's waiting request, a message, a trade's late
 * notice, an RFI. Each is a row of *kind, asked, answered*. In: those rows. Out: what waits now with the oldest
 * first, and for each kind its middle wait in the last 30 days beside the 90 days before, with the change.
 *
 * No kind is blended with another: four kinds that run from minutes to days have no middle that means anything.
 * The wait is the middle one, not the average, so one forgotten question does not move the month.
 *
 * Messages are read by the reading Messages already makes: `questionsFromTurns` takes the turns of
 * `messages/weekStrip.ts`, so this card and the *Answered within an hour* tile can never disagree on what a wait is.
 *
 * The builder's picks, each one name below: the two windows (`NOW_DAYS`, `BEFORE_DAYS`), a question still waiting
 * counted at its wait so far (`waitMs`), *the same* under ten percent (`SAME_UNDER`), and too few to say under five
 * questions in either window (`FEWEST_TO_SAY`).
 *
 * Pure. Nothing reads a database here, and no screen draws it yet: the Bridge's card is PR 2.
 */
import { startOfYmdInAppTzMs, todayYmdInAppTz, ymdAddDays } from '../../utils/dateUtils'
import { val } from '../valuesInPlace'
import { waitWords, type Turn } from '../messages/weekStrip'

// ---------- A question ----------

/** One question: what kind it is, when it was asked, and when it was answered. Null: it still waits. */
export interface Question<K extends string = string> {
  kind: K
  askedMs: number
  answeredMs: number | null
}

/** The rows that are whole: a kind and a real time asked. An answer that is not a real time reads as none yet. */
export function wholeQuestions<Q extends Question>(rows: readonly Q[]): Q[] {
  return rows.flatMap((q): Q[] => {
    if (!q.kind || !Number.isFinite(q.askedMs)) return []
    return q.answeredMs !== null && !Number.isFinite(q.answeredMs) ? [{ ...q, answeredMs: null }] : [q]
  })
}

/**
 * How long a question waited. One still waiting counts at its wait so far, so a month never reads fast by leaving
 * out what nobody answered. An answer stamped before its question reads as no wait.
 */
export function waitMs(q: Question, nowMs: number): number {
  return Math.max(0, (q.answeredMs ?? nowMs) - q.askedMs)
}

/** A turn of Messages as a question: asked at their first line, answered at our first real reply. */
export function questionsFromTurns<K extends string>(turns: readonly Turn[], kind: K): Question<K>[] {
  return turns.map((t) => ({ kind, askedMs: t.inAtMs, answeredMs: t.outAtMs }))
}

// ---------- The two windows ----------

/** The window read now: the last 30 days, today included. */
export const NOW_DAYS = 30
/** The window it is read against: the 90 days before those. */
export const BEFORE_DAYS = 90

/** A span of time, `[fromMs, toMs)`. */
export interface WaitWindow {
  fromMs: number
  toMs: number
}

export interface WaitWindows {
  now: WaitWindow
  before: WaitWindow
}

/** The last 30 days and the 90 before them, cut at the company's day. */
export function waitWindows(now: Date): WaitWindows {
  const today = todayYmdInAppTz(now)
  const start = startOfYmdInAppTzMs(ymdAddDays(today, -(NOW_DAYS - 1)))
  const end = startOfYmdInAppTzMs(ymdAddDays(today, 1))
  const beforeStart = startOfYmdInAppTzMs(ymdAddDays(today, -(NOW_DAYS + BEFORE_DAYS - 1)))
  return { now: { fromMs: start, toMs: end }, before: { fromMs: beforeStart, toMs: start } }
}

/** A question is in the window it was asked in, as Messages counts a turn by when it started. */
const askedIn = (q: Question, w: WaitWindow) => q.askedMs >= w.fromMs && q.askedMs < w.toMs

// ---------- The middle ----------

/** The middle of a list: the one in the middle, or halfway between the two in the middle. Null for an empty list. */
export function middle(values: readonly number[]): number | null {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  const upper = sorted[mid] as number
  return sorted.length % 2 === 1 ? upper : ((sorted[mid - 1] as number) + upper) / 2
}

/** One kind in one window: how many were asked, and their middle wait. */
export interface WindowReading {
  count: number
  /** Null when nothing was asked in the window. */
  middleMs: number | null
}

function windowReading(questions: readonly Question[], w: WaitWindow, nowMs: number): WindowReading {
  const waits = questions.filter((q) => askedIn(q, w)).map((q) => waitMs(q, nowMs))
  return { count: waits.length, middleMs: middle(waits) }
}

// ---------- The change ----------

/** Fewer questions than this in either window, and no change is said. */
export const FEWEST_TO_SAY = 5
/** A change smaller than this share of the earlier middle reads as *the same*. */
export const SAME_UNDER = 0.1

/**
 * How the middle wait moved from the window before to the window now. `percent` is a whole number of the earlier
 * middle. It is null when the earlier middle was no wait at all, which has no percent to be longer by.
 */
export type WaitChange = { kind: 'too_few' } | { kind: 'same' } | { kind: 'shorter'; percent: number } | { kind: 'longer'; percent: number | null }

export function waitChange(now: WindowReading, before: WindowReading): WaitChange {
  if (now.count < FEWEST_TO_SAY || before.count < FEWEST_TO_SAY) return { kind: 'too_few' }
  if (now.middleMs === null || before.middleMs === null) return { kind: 'too_few' }
  if (before.middleMs === 0) return now.middleMs === 0 ? { kind: 'same' } : { kind: 'longer', percent: null }
  const moved = (now.middleMs - before.middleMs) / before.middleMs
  if (Math.abs(moved) < SAME_UNDER) return { kind: 'same' }
  const percent = Math.round(Math.abs(moved) * 100)
  return moved < 0 ? { kind: 'shorter', percent } : { kind: 'longer', percent }
}

/** "54% shorter", "20% longer", "the same", "too few to say". */
export function waitChangeWords(change: WaitChange): string {
  if (change.kind === 'too_few') return 'too few to say'
  if (change.kind === 'same') return 'the same'
  return change.percent === null ? change.kind : `${change.percent}% ${change.kind}`
}

/** A middle wait as words, in the words Messages says a wait: "48 min", "3 h", "2 d 4 h". A dash for none. */
export function middleWaitWords(middleMs: number | null): string {
  return middleMs === null ? '—' : waitWords(middleMs)
}

// ---------- One kind, and all of them ----------

/** One kind's reading: now, the window before, and the change between them. */
export interface KindReading<K extends string = string> {
  kind: K
  now: WindowReading
  before: WindowReading
  change: WaitChange
}

export function kindReading<K extends string>(questions: readonly Question[], kind: K, windows: WaitWindows, nowMs: number): KindReading<K> {
  const mine = questions.filter((q) => q.kind === kind)
  const now = windowReading(mine, windows.now, nowMs)
  const before = windowReading(mine, windows.before, nowMs)
  return { kind, now, before, change: waitChange(now, before) }
}

/** What waits now: every question with no answer, oldest first. */
export function waitingNow<Q extends Question>(questions: readonly Q[]): Q[] {
  return questions.filter((q) => q.answeredMs === null).sort((a, b) => a.askedMs - b.askedMs)
}

/** The whole reading: what waits now, and each kind asked for, in the order asked for. */
export interface QuestionWaits<K extends string, Q extends Question> {
  windows: WaitWindows
  /** Oldest first. However old: a question nobody answered waits until somebody does. */
  waiting: Q[]
  kinds: KindReading<K>[]
}

/**
 * The reading. `kinds` names the kinds to read and their order, so a kind with no question still gets its line.
 * A row of a kind not named still counts among what waits now.
 */
export function questionWaits<Q extends Question, K extends Q['kind']>(rows: readonly Q[], kinds: readonly K[], now: Date): QuestionWaits<K, Q> {
  const questions = wholeQuestions(rows)
  const windows = waitWindows(now)
  const nowMs = now.getTime()
  return { windows, waiting: waitingNow(questions), kinds: kinds.map((kind) => kindReading(questions, kind, windows, nowMs)) }
}

// ---------- The first lines ----------

/** "6 are waiting now.", "1 is waiting now.", "Nothing is waiting now." The count is marked as a value. */
export function waitingNowWords(count: number): string {
  if (count <= 0) return 'Nothing is waiting now.'
  return `${val('count', String(count))} ${count === 1 ? 'is' : 'are'} waiting now.`
}

/** "3 days ago", "1 hour ago", "20 minutes ago", "just now": how long ago a question was asked. */
export function askedAgoWords(askedMs: number, nowMs: number): string {
  const minutes = Math.max(0, Math.floor((nowMs - askedMs) / 60_000))
  if (minutes < 1) return 'just now'
  const said = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'} ago`
  if (minutes < 60) return said(minutes, 'minute')
  const hours = Math.floor(minutes / 60)
  return hours < 24 ? said(hours, 'hour') : said(Math.floor(hours / 24), 'day')
}

/**
 * "The oldest is an RFI, asked 3 days ago." `noun` is the kind as the sentence says it, with its article. The
 * kind and the age are marked as values.
 */
export function oldestWaitingWords(noun: string, askedMs: number, nowMs: number): string {
  return `The oldest is ${val('kind', noun)}, asked ${val('asked', askedAgoWords(askedMs, nowMs))}.`
}
