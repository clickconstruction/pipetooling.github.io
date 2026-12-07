/**
 * The fixtures check (punch list #468, step 2): on a bid set *Beside me* the estimator sees the robot's fixtures
 * by checking them. Every row gets an answer, *Right*, *Wrong count* with the right one, or *Set aside* with its
 * reason, and a row the robot missed is added at the end. Until every row has an answer the fixtures window stays
 * shut. This is the gate moved from the robot's seal to its fixtures.
 *
 * The check shows a row's name, the robot's count and the sheets it is on, and nothing else of the row: its price
 * and the plan text that backs it open with the window, once the read is checked. An answer never writes the
 * robot's row (`20261207192118_robot_fixtures_check.sql`), so the score of the step is of the read as it stood.
 *
 * Pure module: no React, no Supabase. Every sentence a first-timer reads is held to `plainWordsFailures`, and each
 * value in a sentence is marked with `val`, so the screen draws it apart from the words.
 */
import { countedLabel } from '../batchWords'
import { val } from '../valuesInPlace'
import { numberOf, SET_ASIDE_REASON_WORDS, sheetsOf, type SetAsideReason } from './robotFixtures'

export const CHECK_ANSWERS = ['right', 'wrong_count', 'set_aside'] as const
export type CheckAnswer = (typeof CHECK_ANSWERS)[number]

/** The three presses on a row, in the drawing's order and words. */
export const CHECK_ANSWER_WORDS: Record<CheckAnswer, string> = { right: 'Right', wrong_count: 'Wrong count', set_aside: 'Set aside' }

/** Why a row is set aside at the check. *Wrong count* is an answer of its own here, so it is not a reason. */
export const CHECK_SET_ASIDE_REASONS = ['by_others', 'existing', 'alternate', 'not_sure', 'other'] as const satisfies readonly SetAsideReason[]
export type CheckSetAsideReason = (typeof CHECK_SET_ASIDE_REASONS)[number]
export const checkReasonWords = (reason: CheckSetAsideReason): string => SET_ASIDE_REASON_WORDS[reason]

/** The read's own facts the check needs: `bid_fixture_pulls`. */
export type CheckPull = { id: string; read_at: string; check_opened_at?: string | null; checked_at?: string | null }

/** What the check reads of a robot's row. Its price and its backing text are not read here. */
export type CheckRow = {
  id: string
  tag: string
  name: string
  count: number | string
  unit?: string | null
  per_sheet?: unknown
  sequence_order: number
  check_answer?: string | null
  check_count?: number | string | null
  set_aside_reason?: string | null
  taken_at?: string | null
  count_row_id?: string | null
}

/** The columns the check asks for, so a row's price never crosses the wire before the read is checked. */
export const CHECK_ROW_COLUMNS = 'id, tag, name, count, unit, per_sheet, sequence_order, check_answer, check_count, set_aside_reason, taken_at, count_row_id'

/** A fixture she says the robot missed: `bid_fixture_missed_rows`. */
export type MissedRow = { id: string; name: string; count: number | string }

export function checkAnswerOf(row: Pick<CheckRow, 'check_answer'>): CheckAnswer | null {
  return row.check_answer === 'right' || row.check_answer === 'wrong_count' || row.check_answer === 'set_aside' ? row.check_answer : null
}

export function checkReasonOf(row: Pick<CheckRow, 'set_aside_reason'>): CheckSetAsideReason | null {
  return (CHECK_SET_ASIDE_REASONS as readonly string[]).includes(row.set_aside_reason ?? '') ? (row.set_aside_reason as CheckSetAsideReason) : null
}

/** True once the fixture is a row in her count: its answer stands. */
export const checkRowTaken = (row: Pick<CheckRow, 'taken_at' | 'count_row_id'>): boolean => !!row.taken_at && !!row.count_row_id

/** A count as the table prints it: `14`, `2.5`. */
export function countWords(n: number | string | null | undefined): string {
  const x = numberOf(n)
  return x == null ? '0' : String(Math.round(x * 100) / 100)
}

/** The sheets a row was counted on, in the robot's order: *P-201, P-202*. Empty when it names none. */
export function checkSheetsWords(row: Pick<CheckRow, 'per_sheet'>): string {
  const names = sheetsOf(row).map((s) => s.sheet ?? (s.page != null ? `page ${s.page}` : '')).filter(Boolean)
  return [...new Set(names)].join(', ')
}

// ---------- Where the check stands ----------

export type CheckTally = { rows: number; answered: number; right: number; fixed: number; setAside: number; all: boolean }

export function checkTally(rows: ReadonlyArray<Pick<CheckRow, 'check_answer'>>): CheckTally {
  let right = 0
  let fixed = 0
  let setAside = 0
  for (const r of rows) {
    const a = checkAnswerOf(r)
    if (a === 'right') right++
    else if (a === 'wrong_count') fixed++
    else if (a === 'set_aside') setAside++
  }
  const answered = right + fixed + setAside
  return { rows: rows.length, answered, right, fixed, setAside, all: answered === rows.length }
}

/** The share of the bar that is filled, 0 to 100. */
export const checkPercent = (t: CheckTally): number => (t.rows === 0 ? 100 : Math.round((100 * t.answered) / t.rows))

/** The share of its rows the robot had right, as it wrote them: the score of the step. */
export const checkScorePercent = (t: CheckTally): number => (t.rows === 0 ? 0 : Math.round((100 * t.right) / t.rows))

export type CheckStage =
  /** Nothing of the check to draw: the bid is not beside her, or the robot has written no fixtures. */
  | 'none'
  /** The robot's side is shut, with the press that opens the check. */
  | 'shut'
  /** She is answering rows. */
  | 'open'
  /** Every row has its answer: the fixtures window is hers to open. */
  | 'checked'

export type CheckStageInput = {
  /** The bid is set *Beside me* and is not left to a person. */
  beside: boolean
  /** The bid has gone out: the count is the record. */
  sent: boolean
  /** The robot has written its fixtures (`robot_progress().fixtures_at`). */
  hasPull: boolean
  /** The robot's run is sealed. */
  sealed: boolean
  /** Fixtures she took or set aside in the window, before any check (a bid set *Beside me* after its seal). */
  touched: number
  pull: Pick<CheckPull, 'check_opened_at' | 'checked_at'> | null
}

/**
 * Where the check stands on a bid. A bid set *Beside me* after she had already used the window at the seal owes
 * no check: she has seen those fixtures, and a row in her count takes no answer.
 */
export function checkStage({ beside, sent, hasPull, sealed, touched, pull }: CheckStageInput): CheckStage {
  if (!beside || sent || !hasPull) return 'none'
  if (pull?.checked_at) return 'checked'
  if (pull?.check_opened_at) return 'open'
  if (sealed && touched > 0) return 'none'
  return 'shut'
}

/**
 * True when the fixtures window may open. A bid set *Beside me* opens it by the check. Every other bid opens it
 * at the robot's seal, as before the check was built (`sealedOpen` is `buildRobotStage(...).fixturesOpen`).
 */
export function fixturesWindowOpen(stage: CheckStage, sealedOpen: boolean): boolean {
  if (stage === 'checked') return true
  if (stage === 'shut' || stage === 'open') return false
  return sealedOpen
}

// ---------- The words ----------

export const CHECK_TITLE = 'The robot’s fixtures'
export const CHECK_OPEN_LABEL = 'Check the robot’s fixtures'
export const CHECK_WINDOW_LABEL = 'Open the robot’s fixtures'
export const CHECK_COLUMNS = { fixture: 'Fixture', robot: 'Robot', sheets: 'On sheet', answer: 'Your answer' } as const
export const CHECK_COUNT_LABEL = 'The right count'
export const CHECK_REASON_LABEL = 'Why it is set aside'
export const CHECK_BLIND_WORDS = 'The robot did not read your counts, and you have not seen its own.'
export const CHECK_MISSED_HEAD = 'A fixture the robot missed'
export const CHECK_MISSED_WAIT_WORDS = 'A fixture the robot missed is added at the end, once these are answered.'
export const CHECK_MISSED_WORDS = 'Write down a fixture the robot missed. It is kept for the robot. Your own count stays yours to type.'
export const CHECK_MISSED_NAME_LABEL = 'The fixture it missed'
export const CHECK_MISSED_COUNT_LABEL = 'How many'
export const CHECK_MISSED_ADD_LABEL = 'Add it'
export const CHECK_MISSED_REMOVE_LABEL = 'Take it off'
export const CHECK_CHECKED_CHIP = 'Checked by you'

/** About how long the check takes, from its rows: twenty seconds a row, never less than a minute. */
export function checkMinutes(rows: number): number {
  return Math.max(1, Math.ceil((rows * 20) / 60))
}

/** The shut side's bold line: *8 fixtures found.* */
export function checkFoundWords(found: number): string {
  return `${val('found', String(found))} ${found === 1 ? 'fixture' : 'fixtures'} found.`
}

/** The shut side's second line: what she gets and what it costs. */
export function checkCostWords(found: number): string {
  const m = checkMinutes(found)
  return `You see them by checking them. About ${val('minutes', String(m))} ${m === 1 ? 'minute' : 'minutes'}.`
}

/** The line under the bar. */
export function checkProgressWords(t: CheckTally): string {
  if (t.all) return `Every line answered. ${val('right', String(t.right))} right, ${val('fixed', String(t.fixed))} fixed, ${val('aside', String(t.setAside))} set aside.`
  return `${val('answered', String(t.answered))} of ${val('rows', String(t.rows))} lines answered. The robot’s fixtures open when all are.`
}

/** The step's score, once every row is answered. */
export function checkScoreWords(t: CheckTally): string {
  return `The robot had ${val('score', `${checkScorePercent(t)}%`)} of its lines right, as it wrote them.`
}

/** The rows the press takes: every one she called right or fixed that is not in her count yet. */
export function checkTakeIds(rows: ReadonlyArray<CheckRow>): string[] {
  return rows.filter((r) => !checkRowTaken(r) && (checkAnswerOf(r) === 'right' || checkAnswerOf(r) === 'wrong_count')).map((r) => r.id)
}

/** *Take 7 into my count*, with the real number. Dead at zero. */
export function checkTakeLabel(n: number): string {
  return n > 0 ? `${countedLabel('Take', n)} into my count` : 'Take into my count'
}

/** The chip once they are taken: *7 taken into your count.* */
export function checkTakenWords(n: number): string {
  return `${val('taken', String(n))} taken into your count.`
}

/** How many of the rows she called right or fixed are in her count. */
export function checkTakenCount(rows: ReadonlyArray<CheckRow>): number {
  return rows.filter((r) => checkRowTaken(r) && checkAnswerOf(r) !== 'set_aside').length
}

/**
 * Why an answer cannot be kept, in words, or null when it can. The database holds the same rules
 * (`answer_robot_fixture`); these words reach her before the press leaves the screen.
 */
export function checkAnswerRefusal(row: Pick<CheckRow, 'count' | 'taken_at' | 'count_row_id'>, answer: CheckAnswer, count: string | number | null, reason: string | null): string | null {
  if (checkRowTaken(row)) return 'That fixture is in your count already, so its answer stands.'
  if (answer === 'wrong_count') {
    const n = typeof count === 'string' && count.trim() === '' ? null : numberOf(count)
    if (n == null || n < 0) return 'Type the right count.'
    if (Math.round(n * 100) === Math.round((numberOf(row.count) ?? 0) * 100)) return 'That is the robot’s count. Press Right.'
  }
  if (answer === 'set_aside' && !(CHECK_SET_ASIDE_REASONS as readonly string[]).includes(reason ?? '')) return 'Pick the reason it is set aside.'
  return null
}

/** Why a missed row cannot be added, or null when it can. */
export function missedRowRefusal(name: string, count: string | number | null): string | null {
  if (name.trim() === '') return 'Name the fixture the robot missed.'
  if (name.trim().length > 300) return 'That name is too long. Keep it under 300 letters.'
  const n = typeof count === 'string' && count.trim() === '' ? null : numberOf(count)
  if (n == null || n < 0) return 'Type how many the robot missed.'
  return null
}

/** A missed row as its line reads: *Hose bibb, east wall · 1*. */
export function missedRowWords(row: MissedRow): string {
  return `${row.name} · ${val('count', countWords(row.count))}`
}
