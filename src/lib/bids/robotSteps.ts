/**
 * A bid's steps, with the robot under each (punch list #468, step 3; to-dos/robots-bid-alongside/README.md,
 * *Where and how it is offered*). Six boxes on the Counts head and the robot's sheet: Plans, Counts, Takeoff,
 * Labor, Pricing and The number. Each says her standing first and the robot's under it, in one short sentence.
 *
 * The robot's part of a box is the bar's part for that step (`robotLineBar`), so the line and the boxes never
 * disagree. Labor is the one step no robot does, and its box says so. Until the robot can pause (step 4) a box
 * has the states of today, in words.
 *
 * Every value is marked with `val`, so a screen draws it with `ValueSentence`.
 */
import { val } from '../valuesInPlace'
import type { BidFlowFacts } from './bidFlow'
import { CHECK_OPEN_LABEL, checkCostWords } from './robotFixturesCheck'
import { ROBOT_LINE_STEPS, ROBOT_LINE_STEP_WORDS, robotFixturesWait, robotLineBar, robotStoppedForCheck, robotWaitEndWords, type RobotLinePart, type RobotLineStep } from './robotLine'
import type { RobotStageRow } from './robotStage'

export const ROBOT_STEPS = ['plans', 'counts', 'takeoff', 'labor', 'pricing', 'number'] as const
export type RobotStepKey = (typeof ROBOT_STEPS)[number]

export const ROBOT_STEP_WORDS: Record<RobotStepKey, string> = { ...ROBOT_LINE_STEP_WORDS, labor: 'Labor' }

/** The robot's part of a box. `none` is a step no robot does. */
export type RobotStepPart = RobotLinePart | 'none'

/** Her standing on each step the app keeps a fact for. Null while the fact is read. */
export type RobotStepsYou = Record<RobotLineStep, boolean | null> & { sent: boolean }

export const ROBOT_STEPS_WORDS = {
  you: 'You',
  robot: 'Robot',
  filed: 'Filed.',
  notFiled: 'Not filed.',
  started: 'Started.',
  notStarted: 'Not started.',
  numberSet: 'Set.',
  numberNotSet: 'Not set.',
  sent: 'Sent.',
  noRobot: 'No robot does this step today.',
  waitsForPlans: 'Waits for the plans.',
  readingSet: 'Reading the set.',
  readSet: 'Read the set.',
  findingFixtures: 'Finding the fixtures.',
  noFixturesList: 'Done, with no fixtures list.',
  check: 'Check them to see them.',
  goesOnFromCheck: 'It continues with its own counts. Your corrections stay in review.',
  goesOnNextRound: 'It goes on at its next round.',
  wentOnNote: 'The robot went on without your check. A check you finish now still teaches it.',
  onItNow: 'On it now.',
  done: 'Done.',
  wentQuiet: 'Went quiet. Another round picks it up within ten minutes.',
  sealed: 'Sealed.',
  opensWhenSent: 'It opens once yours has gone out.',
  scoresOnValue: 'It scores once your bid value is on record.',
  scored: 'Scored.',
  noFixturesNote: 'The robot sealed its number before it could write its fixtures down. The Plans panel still has its schedules.',
  review: 'Review them',
  openList: 'Open the list',
} as const

function n(v: number | string | null | undefined): number {
  const x = Number(v)
  return Number.isFinite(x) ? x : 0
}

/** Her standing, from the bid's own row and the facts the bid flow strip reads. */
export function robotStepsYou(
  bid: { drive_link?: string | null; plans_link?: string | null; bid_value?: number | null; bid_date_sent?: string | null },
  facts: BidFlowFacts | null | undefined,
): RobotStepsYou {
  const filled = (v: string | null | undefined) => typeof v === 'string' && v.trim().length > 0
  return {
    plans: filled(bid.drive_link) || filled(bid.plans_link),
    counts: facts?.hasCounts ?? null,
    takeoff: facts?.hasTakeoffLines ?? null,
    pricing: facts?.hasPriceAssignments ?? null,
    number: typeof bid.bid_value === 'number' && bid.bid_value > 0,
    sent: filled(bid.bid_date_sent),
  }
}

function youWords(key: RobotStepKey, you: RobotStepsYou | null): string | null {
  if (!you || key === 'labor') return null
  if (key === 'number' && you.sent) return ROBOT_STEPS_WORDS.sent
  const v = you[key]
  if (v == null) return null
  if (key === 'plans') return v ? ROBOT_STEPS_WORDS.filed : ROBOT_STEPS_WORDS.notFiled
  if (key === 'number') return v ? ROBOT_STEPS_WORDS.numberSet : ROBOT_STEPS_WORDS.numberNotSet
  return v ? ROBOT_STEPS_WORDS.started : ROBOT_STEPS_WORDS.notStarted
}

export type RobotStep = {
  key: RobotStepKey
  label: string
  /** Her standing, or null where the app keeps no fact for it. */
  you: string | null
  robot: string
  part: RobotStepPart
  /** The box the eye is sent to: the step that waits on her, or else the one the robot is on. */
  on: boolean
}

/** One line under the boxes, where there is something of hers to do or to know, with the press that does it. */
export type RobotStepsNote = { words: string; press: string | null }

export type RobotSteps = {
  steps: RobotStep[]
  on: RobotStepKey | null
  note: RobotStepsNote | null
  /** The pill's words on the Counts head: *Robot · 8 fixtures to check*. */
  inline: string
  /** Fixtures found on a bid beside her, and her check not finished. */
  waiting: boolean
}

export type RobotStepsInput = {
  row: RobotStageRow
  /** The bid is set Beside me. Anything else reads as blind. */
  beside: boolean
  sent: boolean
  /** When she finished her check of the fixtures, where the screen knows it. */
  fixturesCheckedAt?: string | null
  you: RobotStepsYou | null
  /** The robot's fixtures are open to her on Counts: at its seal, or on a bid beside her once she has checked them. */
  fixturesOpen?: boolean
  /** The robot has said nothing for ten minutes (`RobotProgress.quiet`). */
  quiet?: boolean
  /** Now, where the screen knows it, for a wait that has run out. */
  nowMs?: number
  /** A stamp as the screen says a time: *9:02 AM*. */
  fmtTime: (iso: string) => string
}

function fixturesWords(row: RobotStageRow, fmtTime: (iso: string) => string): string {
  const found = n(row.fixtures_found)
  return `Found ${val('found', String(found))} ${found === 1 ? 'fixture' : 'fixtures'} at ${val('time', fmtTime(row.fixtures_at as string))}.`
}

function doneAtWords(at: string | null | undefined, fmtTime: (iso: string) => string): string {
  return at ? `Done at ${val('time', fmtTime(at))}.` : ROBOT_STEPS_WORDS.done
}

export function robotSteps(input: RobotStepsInput): RobotSteps {
  const { row, fmtTime } = input
  const sealed = !!row.locked_at
  const scored = !!row.scored_at
  // Her check counts for the fixtures on the bid now: a newer read than her check waits on her again.
  const checkedAt = input.fixturesCheckedAt && row.fixtures_at && Date.parse(input.fixturesCheckedAt) >= Date.parse(row.fixtures_at) ? input.fixturesCheckedAt : null
  const waiting = robotFixturesWait({ beside: input.beside, sent: input.sent, row, fixturesCheckedAt: checkedAt })
  const bar = robotLineBar(row, { sealed, countsWaiting: waiting })
  // A run in steps: stopped after its fixtures, so it is on no step and is not quiet.
  const stopped = !sealed && robotStoppedForCheck(row)
  const partOf = (key: RobotLineStep): RobotLinePart => bar[ROBOT_LINE_STEPS.indexOf(key)] ?? 'todo'
  const now = (words: string) => (input.quiet ? ROBOT_STEPS_WORDS.wentQuiet : words)
  const waitsOn = (key: RobotLineStep) => `Waits on ${ROBOT_LINE_STEP_WORDS[key]}.`

  const robotWords = (key: RobotLineStep): string => {
    const part = partOf(key)
    switch (key) {
      case 'plans':
        if (part === 'now') return row.plans_filed ? now(ROBOT_STEPS_WORDS.readingSet) : ROBOT_STEPS_WORDS.waitsForPlans
        return row.read_at ? `Read the set at ${val('time', fmtTime(row.read_at))}.` : ROBOT_STEPS_WORDS.readSet
      case 'counts':
        if (part === 'todo') return waitsOn('plans')
        if (part === 'now') return now(ROBOT_STEPS_WORDS.findingFixtures)
        if (!row.fixtures_at) return ROBOT_STEPS_WORDS.noFixturesList
        if (part === 'waiting') return [fixturesWords(row, fmtTime), ROBOT_STEPS_WORDS.check, robotWaitEndWords(row, fmtTime, input.nowMs)].filter(Boolean).join(' ')
        if (row.went_on_kind === 'unchecked' && row.went_on_at) return `${fixturesWords(row, fmtTime)} Went on without your check at ${val('time', fmtTime(row.went_on_at))}.`
        if (row.went_on_kind === 'checked' && row.went_on_at) return `${fixturesWords(row, fmtTime)} Continued after your check at ${val('time', fmtTime(row.went_on_at))}.`
        if (stopped) return `${fixturesWords(row, fmtTime)} ${checkedAt && input.beside ? ROBOT_STEPS_WORDS.goesOnFromCheck : ROBOT_STEPS_WORDS.goesOnNextRound}`
        return checkedAt && input.beside ? `${fixturesWords(row, fmtTime)} Checked by you at ${val('time', fmtTime(checkedAt))}.` : fixturesWords(row, fmtTime)
      case 'takeoff':
        if (part === 'todo') return waitsOn('counts')
        return part === 'now' ? now(ROBOT_STEPS_WORDS.onItNow) : doneAtWords(row.counted_at, fmtTime)
      case 'pricing':
        if (part === 'todo') return waitsOn('takeoff')
        return part === 'now' ? now(ROBOT_STEPS_WORDS.onItNow) : doneAtWords(row.priced_at, fmtTime)
      case 'number': {
        if (part === 'todo') return waitsOn('pricing')
        if (part === 'now') return now(ROBOT_STEPS_WORDS.onItNow)
        const sealedWords = row.locked_at ? `Sealed at ${val('time', fmtTime(row.locked_at))}.` : ROBOT_STEPS_WORDS.sealed
        const then = scored ? ROBOT_STEPS_WORDS.scored : input.sent ? ROBOT_STEPS_WORDS.scoresOnValue : ROBOT_STEPS_WORDS.opensWhenSent
        return `${sealedWords} ${then}`
      }
    }
  }

  const onLine: RobotLineStep | null = waiting ? 'counts' : (ROBOT_LINE_STEPS[bar.indexOf('now')] ?? null)
  const steps: RobotStep[] = ROBOT_STEPS.map((key) => {
    if (key === 'labor') return { key, label: ROBOT_STEP_WORDS.labor, you: null, robot: ROBOT_STEPS_WORDS.noRobot, part: 'none', on: false }
    return { key, label: ROBOT_STEP_WORDS[key], you: youWords(key, input.you), robot: robotWords(key), part: partOf(key), on: key === onLine }
  })

  const found = n(row.fixtures_found)
  const taken = n(row.fixtures_taken)
  let inline: string
  if (waiting) inline = `${found} ${found === 1 ? 'fixture' : 'fixtures'} to check`
  else if (scored) inline = 'scored'
  else if (sealed && input.sent) inline = 'sent, score pending'
  else if (sealed && row.fixtures_at) inline = taken > 0 ? `${taken} of ${found} fixtures on your count` : `fixtures ready · ${found}`
  else if (sealed) inline = 'sealed, no fixtures list'
  else if (stopped) inline = 'goes on at its next round'
  else if (input.quiet) inline = 'went quiet'
  else if (onLine === 'plans' && !row.plans_filed) inline = 'waiting for plans'
  else inline = onLine ? `on ${ROBOT_STEP_WORDS[onLine]}` : 'working'

  const setAside = n(row.fixtures_set_aside)
  let note: RobotStepsNote | null = null
  if (waiting) note = { words: checkCostWords(found), press: CHECK_OPEN_LABEL }
  else if (input.beside && !input.sent && !sealed && !checkedAt && !!row.fixtures_at && row.went_on_kind === 'unchecked') {
    note = { words: ROBOT_STEPS_WORDS.wentOnNote, press: CHECK_OPEN_LABEL }
  }
  else if (input.fixturesOpen && !input.sent && taken > 0) {
    const aside = setAside === 0 ? '' : setAside === 1 ? ' 1 is set aside.' : ` ${val('count', String(setAside))} are set aside.`
    note = { words: `You took ${val('count', String(taken))} of the robot’s ${val('found', String(found))} fixtures.${aside}`, press: ROBOT_STEPS_WORDS.openList }
  } else if (input.fixturesOpen && !input.sent) {
    note = { words: `The robot’s fixtures are ready. ${val('found', String(found))} found, ${val('count', String(n(row.fixtures_sure)))} sure. You can add the ones you want to your count.`, press: ROBOT_STEPS_WORDS.review }
  } else if (sealed && !row.fixtures_at && !input.sent) note = { words: ROBOT_STEPS_WORDS.noFixturesNote, press: null }

  return { steps, on: onLine, note, inline: `Robot · ${inline}`, waiting }
}
