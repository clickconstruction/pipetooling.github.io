/**
 * What the office answered on a lien past its suit day (v2.9201, punch list #472 step 7; the owner's pick of
 * 2026-12-02, *Yes, every pick*: three answers, kept on the lien with who and when).
 *
 * A filed lien nobody paid and nobody released reaches the last day to file suit on it. The Board moves it to the
 * closed end *Suit day passed · lien lapsed*, where it stays until someone says what happened: *Suit was filed*,
 * *Released*, or *Let it lapse, ask the attorney*. The answer is a fact a person states. The app counts the days and
 * does not judge the law, so no answer here voids, files or releases anything.
 *
 * The answer lives in the `fields` the affidavit row already saves (`job_lien_filings`, kind `affidavit`), one per
 * lien, beside the two facts a payoff keeps there (`lienPayoffFields.ts`). No migration.
 *
 * An answered lien leaves the closed end. It is still reachable for ninety days from the line under the bin, so a
 * wrong answer can be taken back (`LAPSED_ANSWER_KEEP_DAYS`, the days *Lien released* keeps a lien).
 *
 * Pure; tested beside it. The write is `lienLapsedAnswerIo.ts`, the reader `lienInPlace.ts`, the window
 * `LienLapsedWindow.tsx`.
 */
import { calendarYmdInAppTzFromIso } from '../../utils/dateUtils'
import { countedLabel } from '../batchWords'
import { val } from '../valuesInPlace'
import { daysBetweenYmd, formatYmdMonthDay } from './billedExpectedPay'

export type LapsedAnswerKey = 'suit_filed' | 'released' | 'let_lapse'

/** The answer as the row keeps it: which one, who gave it and when. */
export type LapsedAnswer = { answer: LapsedAnswerKey; by: string; name: string; at: string }

export const LAPSED_ANSWER_FIELD = 'lapsedAnswer'

/** An answered lien can be reached from the closed end's line for this many days after its answer. */
export const LAPSED_ANSWER_KEEP_DAYS = 90

const KEYS: ReadonlyArray<LapsedAnswerKey> = ['suit_filed', 'released', 'let_lapse']

const asObject = (fields: unknown): Record<string, unknown> => (fields && typeof fields === 'object' && !Array.isArray(fields) ? { ...(fields as Record<string, unknown>) } : {})

/** The answer off an affidavit row's `fields`, or null when the row holds none or a broken one. */
export function readLapsedAnswer(fields: unknown): LapsedAnswer | null {
  const raw = asObject(fields)[LAPSED_ANSWER_FIELD]
  if (!raw || typeof raw !== 'object') return null
  const a = raw as Record<string, unknown>
  const answer = KEYS.find((k) => k === a.answer)
  const at = typeof a.at === 'string' ? a.at : ''
  if (!answer || !at) return null
  return { answer, by: typeof a.by === 'string' ? a.by : '', name: typeof a.name === 'string' ? a.name.trim() : '', at }
}

/** The row's `fields` with the answer in it, or taken off with null, and every other field kept. */
export function lapsedAnswerPatch(fields: unknown, answer: LapsedAnswer | null): Record<string, unknown> {
  const out = asObject(fields)
  if (answer) out[LAPSED_ANSWER_FIELD] = { answer: answer.answer, by: answer.by, name: answer.name, at: answer.at }
  else delete out[LAPSED_ANSWER_FIELD]
  return out
}

/** An answer as the press makes it: which one, who pressed and when. */
export function lapsedAnswerNow(answer: LapsedAnswerKey, who: { id: string; name: string }, atIso: string): LapsedAnswer {
  return { answer, by: who.id, name: who.name.trim(), at: atIso }
}

/** Whole days since the answer was given, by the app's calendar; null when its day does not read. */
export function lapsedAnswerAgeDays(answer: LapsedAnswer, todayYmd: string): number | null {
  const day = calendarYmdInAppTzFromIso(answer.at)
  return day ? daysBetweenYmd(day, todayYmd) : null
}

/** Whether an answered lien is still reachable from the closed end's line. An answer whose day does not read is kept in reach. */
export function lapsedAnswerInReach(answer: LapsedAnswer, todayYmd: string): boolean {
  const age = lapsedAnswerAgeDays(answer, todayYmd)
  return age == null || age <= LAPSED_ANSWER_KEEP_DAYS
}

const TITLE: Record<LapsedAnswerKey, string> = {
  suit_filed: 'Suit was filed',
  released: 'Released',
  let_lapse: 'Let it lapse, ask the attorney',
}

/** The answer's name, as the window and the kept line say it. */
export function lapsedAnswerTitle(key: LapsedAnswerKey): string {
  return TITLE[key]
}

/** The line under the closed end while an answered lien is in reach: *2 answered in the last 90 days*. '' with none. */
export function lapsedAnsweredFoot(n: number): string {
  return n > 0 ? `${n} answered in the last ${LAPSED_ANSWER_KEEP_DAYS} days` : ''
}

/** The door at the end of that line. */
export const LAPSED_ANSWERED_DOOR = 'Show ›'

/** The bin's press, over the liens with no answer yet: *Answer 2 ›*. */
export function lapsedAnswerPress(n: number): string {
  return `${countedLabel('Answer', n)} ›`
}

export type LapsedWindowAnswer = {
  key: LapsedAnswerKey
  title: string
  /** What the answer means, said before it is pressed. */
  words: string
  /** The press, naming its act. */
  press: string
  /** This is the answer the lien already keeps: the press is dead and the row says so. */
  kept: boolean
}

export type LapsedWindow = {
  title: string
  /** "4127 · ZZ Test Oak St". */
  sub: string
  /** What closed, one sentence each. */
  closed: string[]
  /** Where the day comes from, and what the app does not do. */
  from: { words: string; note: string }
  /** The answer the lien keeps, with who and when, its values marked (`val`); null with none. */
  kept: string | null
  /** The press that takes the kept answer off; null with none. */
  takeBack: string | null
  answers: LapsedWindowAnswer[]
  /** Shown in place of the presses to someone who cannot answer; null for the office. */
  readOnly: string | null
}

export type LapsedWindowFacts = {
  jobNumber: string
  jobName: string
  /** The last day to file suit (YYYY-MM-DD), or null when it does not read. */
  suitYmd: string | null
  todayYmd: string
  answer: LapsedAnswer | null
  /** The office answers. Everyone else reads. */
  canAnswer: boolean
}

const dayWithYear = (ymd: string, todayYmd: string): string => {
  const year = ymd.slice(0, 4)
  return year && year !== todayYmd.slice(0, 4) ? `${formatYmdMonthDay(ymd)}, ${year}` : formatYmdMonthDay(ymd)
}

const WORDS: Record<LapsedAnswerKey, string> = {
  suit_filed: 'A suit to foreclose the lien was filed in time. The lien stands while the suit runs.',
  released: 'A release was recorded at the county. Use this when the release was made outside the app.',
  let_lapse: 'No suit was filed. Ask the attorney what the lapsed lien means for this job.',
}

const PRESS: Record<LapsedAnswerKey, (number: string) => string> = {
  suit_filed: (n) => `Record suit filed on ${n}`,
  released: (n) => `Record ${n} released`,
  let_lapse: (n) => `Record ${n} lapsed`,
}

export const LAPSED_FROM_NOTE = 'The app counts the days and does not judge the law. An answer here records what happened. It does not file, release or void anything.'
export const LAPSED_OFFICE_ONLY = 'The office answers a lapsed lien.'
export const LAPSED_KEPT_WORDS = 'Your name and today are kept on the lien with the answer.'
export const LAPSED_TAKE_BACK = 'Take the answer back'

/** *Alex Rivera answered Suit was filed on Dec 2.*, with its values marked. The name falls back to *Someone*. */
export function lapsedAnswerKeptWords(answer: LapsedAnswer, todayYmd: string): string {
  const day = calendarYmdInAppTzFromIso(answer.at)
  return `${val('who', answer.name || 'Someone')} answered ${val('answer', TITLE[answer.answer])} on ${val('day', day ? dayWithYear(day, todayYmd) : 'a day that does not read')}.`
}

/** Everything the window says about one lapsed lien. */
export function buildLapsedWindow(f: LapsedWindowFacts): LapsedWindow {
  const number = f.jobNumber || '—'
  return {
    title: 'The suit day has passed',
    sub: [number, f.jobName.trim()].filter(Boolean).join(' · '),
    closed: [
      f.suitYmd ? `The last day to file suit on this lien was ${dayWithYear(f.suitYmd, f.todayYmd)}.` : 'The last day to file suit on this lien has passed.',
      'Nothing on record says a payment came in or a release was recorded.',
    ],
    from: { words: 'The suit day is counted from the last day the affidavit could be filed.', note: LAPSED_FROM_NOTE },
    kept: f.answer ? lapsedAnswerKeptWords(f.answer, f.todayYmd) : null,
    takeBack: f.answer && f.canAnswer ? LAPSED_TAKE_BACK : null,
    answers: f.canAnswer ? KEYS.map((key) => ({ key, title: TITLE[key], words: WORDS[key], press: PRESS[key](number), kept: f.answer?.answer === key })) : [],
    readOnly: f.canAnswer ? null : LAPSED_OFFICE_ONLY,
  }
}

/** The toast after an answer is kept. */
export function lapsedAnswerToast(number: string, key: LapsedAnswerKey): string {
  return `Recorded on ${number || 'the lien'}: ${TITLE[key]}.`
}

/** The toast after an answer is taken back. */
export function lapsedTakeBackToast(number: string): string {
  return `The answer is off ${number || 'the lien'}. It is back at the closed end.`
}
