/**
 * The robot's line (punch list #468, step 3; to-dos/robots-bid-alongside/README.md, *How a bid says its robot*).
 * One line of words and a bar of five say what the mark's outline, fill and ring said in a code. The line
 * answers two things in order: has a robot picked the bid up, and if so, where is it. A bid no robot has is
 * never blank: it says why.
 *
 * One kernel writes it for every place a bid is drawn, as `robotRowState` decides the mark. It reads what the
 * app reads already: the row's state, the `robot_progress()` row with its fixture columns, and the bid's way.
 * Until the robot can pause (step 4) the line has the states of today in words, with one state of the new
 * way: on a bid set Beside me, fixtures found and not checked wait on her.
 *
 * Every value is marked with `val`, so a screen draws it with `ValueSentence` and reads it aloud with
 * `plainSentence`.
 */
import { plainSentence, val } from '../valuesInPlace'
import type { RobotProgress } from './robotProgress'
import { formatDeltaPct, type RobotRowState } from './robotRowState'
import type { RobotStageRow } from './robotStage'

/** The five steps of the bar, left to right. The same five wherever this card names a bid's steps. */
export const ROBOT_LINE_STEPS = ['plans', 'counts', 'takeoff', 'pricing', 'number'] as const
export type RobotLineStep = (typeof ROBOT_LINE_STEPS)[number]

export const ROBOT_LINE_STEP_WORDS: Record<RobotLineStep, string> = {
  plans: 'Plans',
  counts: 'Counts',
  takeoff: 'Takeoff',
  pricing: 'Pricing',
  number: 'The number',
}

/** A part of the bar. `unchecked` is drawn from step 4 on, when the robot can go on without her check. */
export type RobotLinePart = 'done' | 'unchecked' | 'waiting' | 'question' | 'now' | 'todo'

export const ROBOT_LINE_PART_WORDS: Record<RobotLinePart, string> = {
  done: 'Done',
  unchecked: 'Done, and the robot went on without your check',
  waiting: 'Done, and waiting on your check',
  question: 'Waiting for an answer before this step can finish',
  now: 'The robot is on this step now',
  todo: 'Not reached yet',
}

/** The bar's fills, the same wherever a part is drawn. Status colours stay literal. The part not reached is the page's own border. */
export const ROBOT_LINE_PART_FILL: Record<RobotLinePart, string> = {
  done: '#15803d',
  unchecked: '#86efac',
  waiting: '#d97706',
  question: 'var(--text-amber-700)',
  now: '#2563eb',
  todo: 'var(--border-strong)',
}

/** The states a board counts and narrows to, in the order of its chips. */
export const ROBOT_LINE_GROUPS = ['none', 'working', 'waits', 'done', 'blind', 'left'] as const
export type RobotLineGroup = (typeof ROBOT_LINE_GROUPS)[number]

export const ROBOT_LINE_GROUP_WORDS: Record<RobotLineGroup, string> = {
  none: 'Not picked up',
  working: 'Robot working',
  waits: 'Waits on you',
  done: 'Done',
  blind: 'Blind',
  left: 'Left to you',
}

export type RobotLineTone = 'gray' | 'blue' | 'amber' | 'green'

/** What the press in the line does. The screen owns the act; the kernel owns which one and its words. */
export type RobotLinePressKey = 'needs' | 'check' | 'compare' | 'back-in'
export type RobotLinePress = { key: RobotLinePressKey; label: string }

export type RobotLine = {
  group: RobotLineGroup
  tone: RobotLineTone
  /** Has a robot picked it up? *Robot 2 picked it up at 9:02.* Values marked with `val`. */
  head: string
  /** Where it is, or why none has it. *Plans: reading the sheets, 12 of 31 sheets.* */
  line: string
  /** Full guidance for the status sheet, separate from the compact bid line. */
  detail?: string
  /** Recorded times for the draft or latest Astra turn, in company time. */
  timeHint?: string
  press: RobotLinePress | null
  /**
   * What the line waits on a person for, where its press is on its own sheet: the words of the button that
   * opens the sheet, and why, in one sentence. Astra's line carries it.
   */
  asks?: { label: string; why: string }
  /** The five parts, or null where no robot's run has steps to draw. */
  bar: RobotLinePart[] | null
}

export type RobotLineInput = {
  state: RobotRowState
  /** The bid's `robot_progress()` row, null when none is read. */
  row: RobotStageRow | null
  /** That row built by `buildRobotProgress`, for the words inside a step and the quiet. */
  progress: RobotProgress | null
  /** The bid is set Beside me, and Beside me is offered on it. Anything else reads as blind. */
  beside: boolean
  /** When she finished her check of the fixtures, where the screen knows it. */
  fixturesCheckedAt?: string | null
  sent: boolean
  /** Now, where the screen knows it: a wait that has run out is said as the next round, not as a time gone by. */
  nowMs?: number
  /** A stamp as the screen says a time: *9:02*, or *Thu 9:02* on another day. */
  fmtTime: (iso: string) => string
}

export const ROBOT_LINE_WORDS = {
  noRobotYet: 'No robot yet.',
  nextRound: 'The next round picks it up.',
  cannotStart: 'No robot can start.',
  plumbingOnly: 'The robots bid plumbing only for now.',
  seeNeeds: 'See what it needs',
  answer: 'Answer it',
  waitsOnYou: 'Waits on you.',
  waitsForAnswer: 'It waits for your answer.',
  check: 'Check them to see them',
  goesOnNextRound: 'The robot goes on without your check at its next round.',
  goesOnFromCheck: 'You checked its fixtures. It continues with its own counts. Your corrections stay in review.',
  stoppedAtFixtures: 'It stopped after its fixtures and goes on at its next round.',
  pickedUp: 'A robot picked it up.',
  working: 'It is working.',
  wentQuiet: 'The robot went quiet. Another round picks it up within ten minutes.',
  opensWhenSent: 'Its number opens once yours has gone out.',
  scoresOnValue: 'It scores once your bid value is on record.',
  scored: 'Scored.',
  numberOpen: 'The robot’s number is open.',
  compare: 'See it beside yours',
  leftToYou: 'Left to you.',
  noRobotOnIt: 'No robot is on this bid.',
  backIn: 'Let the robot back in',
} as const

function n(v: number | string | null | undefined): number {
  const x = Number(v)
  return Number.isFinite(x) ? x : 0
}

function lowerFirst(s: string): string {
  return s ? s[0]!.toLowerCase() + s.slice(1) : s
}

/** The stamp each of the five steps leaves on the `robot_progress()` row. */
function stepStamps(row: RobotStageRow): Record<RobotLineStep, string | null> {
  return {
    plans: row.read_at ?? null,
    counts: row.fixtures_at ?? null,
    takeoff: row.counted_at ?? null,
    pricing: row.priced_at ?? null,
    number: row.locked_at ?? null,
  }
}

/**
 * How many of the five steps are done. Done is contiguous from the left: a later stamp without an earlier one
 * (a takeoff with no fixtures list) still counts the earlier steps as passed, as the ring's kernel counts.
 */
export function robotLineStepsDone(row: RobotStageRow): number {
  const at = stepStamps(row)
  for (let i = ROBOT_LINE_STEPS.length - 1; i >= 0; i--) {
    if (at[ROBOT_LINE_STEPS[i]!]) return i + 1
  }
  return 0
}

/**
 * A run in steps (punch list #468, step 4): the robot stopped after its fixtures, for her check, and has not gone
 * on. It is on no step while it is stopped.
 */
export function robotStoppedForCheck(row: RobotStageRow | null | undefined): boolean {
  return !!row?.fixtures_wait_until && !row.went_on_at && !row.locked_at
}

/**
 * The bar's five parts for a run. `countsWaiting` draws Counts as waiting on her check. A run that went on when
 * its wait ran out draws Counts as done without her check, and a stopped run is on no step.
 */
export function robotLineBar(row: RobotStageRow | null, opts: { sealed: boolean; countsWaiting: boolean }): RobotLinePart[] {
  const done = opts.sealed ? ROBOT_LINE_STEPS.length : row ? robotLineStepsDone(row) : 0
  const stopped = !opts.sealed && robotStoppedForCheck(row)
  return ROBOT_LINE_STEPS.map((key, i) => {
    if (i < done) {
      if (key !== 'counts') return 'done'
      if (opts.countsWaiting) return 'waiting'
      return row?.went_on_kind === 'unchecked' ? 'unchecked' : 'done'
    }
    return i === done && !stopped ? 'now' : 'todo'
  })
}

/** The bar's words for a screen reader: *Plans: Done. Counts: Done, and waiting on your check.* */
export function robotLineBarWords(parts: readonly RobotLinePart[]): string {
  return ROBOT_LINE_STEPS.map((key, i) => `${ROBOT_LINE_STEP_WORDS[key]}: ${ROBOT_LINE_PART_WORDS[parts[i] ?? 'todo']}.`).join(' ')
}

/** *Robot 2 picked it up at 9:02.* With no row, the plain sentence. */
function pickedUpWords(input: RobotLineInput): string {
  const row = input.row
  if (!row?.claimed_at) return ROBOT_LINE_WORDS.pickedUp
  const host = row.key_label?.trim()
  const who = host ? val('robot', host) : 'A robot'
  return `${who} picked it up at ${val('time', input.fmtTime(row.claimed_at))}.`
}

/** *Counts: 8 fixtures found at 9:14.* */
function fixturesFoundWords(row: RobotStageRow, fmtTime: (iso: string) => string): string {
  const found = n(row.fixtures_found)
  const noun = found === 1 ? 'fixture' : 'fixtures'
  return `${ROBOT_LINE_STEP_WORDS.counts}: ${val('found', String(found))} ${noun} found at ${val('time', fmtTime(row.fixtures_at as string))}.`
}

/**
 * Fixtures found on a bid beside her, her check not finished, the bid not sent: they wait on her. They stop
 * waiting when the robot has gone on without her check (punch list #468, step 4): a check she finishes then still
 * teaches, and nothing waits on it.
 */
export function robotFixturesWait(input: Pick<RobotLineInput, 'beside' | 'sent' | 'row' | 'fixturesCheckedAt'>): boolean {
  return input.beside && !input.sent && !!input.row?.fixtures_at && !input.fixturesCheckedAt && input.row.went_on_kind !== 'unchecked'
}

/**
 * When a waiting robot goes on without her check: *The robot goes on without your check at 1:14 PM.* Empty on a
 * run that does not wait. A wait that has run out reads as the next round.
 */
export function robotWaitEndWords(row: RobotStageRow | null | undefined, fmtTime: (iso: string) => string, nowMs?: number): string {
  if (!row || !robotStoppedForCheck(row)) return ''
  const until = Date.parse(row.fixtures_wait_until as string)
  if (!Number.isFinite(until) || (nowMs != null && nowMs >= until)) return ROBOT_LINE_WORDS.goesOnNextRound
  return `The robot goes on without your check at ${val('time', fmtTime(row.fixtures_wait_until as string))}.`
}

/**
 * The line for one bid, or null where the mark says something else than a robot's standing: a decided bid's
 * reference grade, and a bid with nothing to say.
 */
export function robotLine(input: RobotLineInput): RobotLine | null {
  const { state, row, progress, fmtTime } = input
  if (state.kind === 'none' || state.kind === 'grade') return null

  if (state.kind === 'off') {
    if (state.reason === 'opt-out') {
      return { group: 'left', tone: 'gray', head: ROBOT_LINE_WORDS.leftToYou, line: ROBOT_LINE_WORDS.noRobotOnIt, press: { key: 'back-in', label: ROBOT_LINE_WORDS.backIn }, bar: null }
    }
    return { group: 'none', tone: 'gray', head: ROBOT_LINE_WORDS.cannotStart, line: ROBOT_LINE_WORDS.plumbingOnly, press: null, bar: null }
  }

  if (state.kind === 'needs') {
    const blocking = state.gaps.find((g) => g.required)
    if (blocking) {
      return { group: 'none', tone: 'amber', head: ROBOT_LINE_WORDS.cannotStart, line: `${blocking.label}.`, press: { key: 'needs', label: ROBOT_LINE_WORDS.seeNeeds }, bar: null }
    }
    const q = state.questions
    const head = q === 1 ? 'The robot has a question.' : `The robot has ${val('count', String(q))} questions.`
    return { group: 'waits', tone: 'amber', head, line: ROBOT_LINE_WORDS.waitsForAnswer, press: { key: 'needs', label: ROBOT_LINE_WORDS.answer }, bar: null }
  }

  if (state.kind === 'queued') {
    return { group: 'none', tone: 'gray', head: ROBOT_LINE_WORDS.noRobotYet, line: ROBOT_LINE_WORDS.nextRound, press: null, bar: null }
  }

  if (state.kind === 'scored') {
    const delta = formatDeltaPct(state.deltaPct)
    return {
      group: 'done',
      tone: 'green',
      head: ROBOT_LINE_WORDS.scored,
      line: delta ? `The robot was ${val('delta', delta)} against your number.` : ROBOT_LINE_WORDS.numberOpen,
      press: state.twinBidNumber ? { key: 'compare', label: ROBOT_LINE_WORDS.compare } : null,
      bar: robotLineBar(row, { sealed: true, countsWaiting: false }),
    }
  }

  // Working or sealed. What waits on her is said first.
  const sealed = state.kind === 'sealed'
  if (robotFixturesWait(input)) {
    return {
      group: 'waits',
      tone: 'amber',
      head: ROBOT_LINE_WORDS.waitsOnYou,
      line: [fixturesFoundWords(row as RobotStageRow, fmtTime), robotWaitEndWords(row, fmtTime, input.nowMs)].filter(Boolean).join(' '),
      press: { key: 'check', label: ROBOT_LINE_WORDS.check },
      bar: robotLineBar(row, { sealed, countsWaiting: true }),
    }
  }

  if (sealed) {
    const lockedAt = state.lockedAt ?? row?.locked_at ?? null
    const sealedWords = lockedAt ? `Sealed at ${val('time', fmtTime(lockedAt))}.` : 'Sealed.'
    if (input.sent) {
      return { group: 'done', tone: 'green', head: sealedWords, line: ROBOT_LINE_WORDS.scoresOnValue, press: null, bar: robotLineBar(row, { sealed: true, countsWaiting: false }) }
    }
    if (input.beside) {
      return { group: 'done', tone: 'green', head: sealedWords, line: ROBOT_LINE_WORDS.opensWhenSent, press: null, bar: robotLineBar(row, { sealed: true, countsWaiting: false }) }
    }
    return { group: 'blind', tone: 'gray', head: `Blind. ${sealedWords}`, line: ROBOT_LINE_WORDS.opensWhenSent, press: null, bar: null }
  }

  const bar = robotLineBar(row, { sealed: false, countsWaiting: false })
  const head = pickedUpWords(input)
  // Stopped after its fixtures and nothing waits on her: it is not quiet, it goes on at its next round.
  if (robotStoppedForCheck(row)) {
    const line = input.beside && input.fixturesCheckedAt ? ROBOT_LINE_WORDS.goesOnFromCheck : ROBOT_LINE_WORDS.stoppedAtFixtures
    return { group: 'working', tone: 'blue', head, line, press: null, bar }
  }
  if (progress?.quiet) {
    return { group: 'working', tone: 'amber', head, line: ROBOT_LINE_WORDS.wentQuiet, press: null, bar }
  }
  const nowStep = ROBOT_LINE_STEPS[bar.indexOf('now')]
  // The step's own name said twice adds nothing: *Pricing: pricing.* reads *Pricing.*
  const said = progress && !progress.sealed && !progress.void ? progress.words : ''
  const inside = /\s/.test(said.trim()) ? said : ''
  const line = nowStep && inside ? `${ROBOT_LINE_STEP_WORDS[nowStep]}: ${lowerFirst(inside)}` : nowStep ? `${ROBOT_LINE_STEP_WORDS[nowStep]}.` : ROBOT_LINE_WORDS.working
  return { group: 'working', tone: 'blue', head, line, press: null, bar }
}

/**
 * A stamp as the line says a time: *9:02 AM* on the day itself, *Thu 9:02 AM* on another day. The day is the
 * company's own, so a card reads the same on every phone.
 */
export function robotLineTime(iso: string, nowMs: number, timeZone: string): string {
  const t = Date.parse(iso)
  if (!Number.isFinite(t)) return ''
  const day = (ms: number) => new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms))
  const time = new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', minute: '2-digit' }).format(new Date(t))
  if (day(t) === day(nowMs)) return time
  const weekday = new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short' }).format(new Date(t))
  return `${weekday} ${time}`
}

/**
 * What a press on the words opens, as a press on the mark did: the robot's sheet, the sheet of what it needs,
 * her bid beside the robot's, the way back for a bid left to her, or nothing.
 */
export type RobotLineOpen = 'status' | 'needs' | 'compare' | 'left' | null

export function robotLineOpens(state: RobotRowState, opts: { sent: boolean; hasTwin: boolean }): RobotLineOpen {
  switch (state.kind) {
    case 'needs':
      return 'needs'
    case 'scored':
      return opts.hasTwin ? 'compare' : 'status'
    case 'working':
      return opts.sent && opts.hasTwin ? 'compare' : 'status'
    case 'queued':
    case 'sealed':
      return 'status'
    case 'off':
      return state.reason === 'opt-out' ? 'left' : null
    default:
      return null
  }
}

/** The line as one plain string, for a title and for a screen reader. */
export function robotLinePlain(line: RobotLine): string {
  return [plainSentence(line.head), plainSentence(line.line)].filter(Boolean).join(' ')
}

/** How many bids stand in each state, for the chips over a board. */
export function robotLineGroupCounts(lines: ReadonlyArray<RobotLine | null>): Record<RobotLineGroup, number> {
  const counts = Object.fromEntries(ROBOT_LINE_GROUPS.map((g) => [g, 0])) as Record<RobotLineGroup, number>
  for (const l of lines) if (l) counts[l.group] += 1
  return counts
}
