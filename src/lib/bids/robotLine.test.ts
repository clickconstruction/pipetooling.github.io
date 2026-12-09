import { describe, expect, it } from 'vitest'
import { APP_CALENDAR_TZ } from '../../utils/dateUtils'
import { plainSentence } from '../valuesInPlace'
import { buildRobotProgress } from './robotProgress'
import {
  ROBOT_LINE_GROUPS,
  ROBOT_LINE_GROUP_WORDS,
  ROBOT_LINE_STEPS,
  ROBOT_LINE_WORDS,
  robotLine,
  robotLineBar,
  robotLineGroupCounts,
  robotLineOpens,
  robotLinePlain,
  robotLineStepsDone,
  robotLineTime,
  robotStoppedForCheck,
  robotWaitEndWords,
  type RobotLineInput,
} from './robotLine'
import type { RobotRowState } from './robotRowState'
import type { RobotStageRow } from './robotStage'

const NOW = Date.parse('2026-12-08T15:20:00Z')
const fmtTime = (iso: string) => iso.slice(11, 16)

function row(over: Partial<RobotStageRow> = {}): RobotStageRow {
  return {
    bid_id: 'bid-1',
    shell_bid_id: 'shell-1',
    shell_bid_number: '900',
    run_status: 'open',
    claimed_at: '2026-12-08T15:02:00Z',
    plans_filed: true,
    read_at: null,
    counted_at: null,
    priced_at: null,
    locked_at: null,
    scored_at: null,
    questions_at: null,
    heartbeat_at: '2026-12-08T15:19:00Z',
    heartbeat_state: 'working',
    heartbeat_stage: null,
    heartbeat_progress: null,
    heartbeat_is_round: false,
    key_label: 'Robot 2',
    key_last_seen_at: '2026-12-08T15:19:00Z',
    median_minutes: null,
    ...over,
  }
}

const WORKING: RobotRowState = { kind: 'working', title: '', twinBidNumber: null }
const SEALED: RobotRowState = { kind: 'sealed', title: '', lockedAt: '2026-12-08T16:40:00Z', twinBidNumber: null }

function line(over: Partial<RobotLineInput> & { state: RobotRowState }) {
  const r = over.row === undefined ? null : over.row
  return robotLine({
    row: r,
    progress: r ? buildRobotProgress(r, NOW) : null,
    beside: false,
    sent: false,
    fmtTime,
    ...over,
  })
}

describe('robotLine: a bid no robot has is never blank', () => {
  it('says no robot yet, and that the next round picks it up', () => {
    const l = line({ state: { kind: 'queued', title: '' } })
    expect(l).toMatchObject({ group: 'none', tone: 'gray', head: 'No robot yet.', line: 'The next round picks it up.', press: null, bar: null })
  })

  it('says what stops a robot, with the press that mends it', () => {
    const l = line({
      state: { kind: 'needs', badge: '?', title: '', questions: 0, gaps: [{ key: 'due-date', label: 'No due date', fix: '', required: false }, { key: 'plans', label: 'No plans yet', fix: '', required: true }] },
    })
    expect(l).toMatchObject({ group: 'none', tone: 'amber', head: 'No robot can start.', line: 'No plans yet.', press: { key: 'needs', label: 'See what it needs' }, bar: null })
  })

  it('a division the robots do not bid says so, with no press', () => {
    const l = line({ state: { kind: 'off', reason: 'division', title: '' } })
    expect(l).toMatchObject({ group: 'none', head: 'No robot can start.', line: ROBOT_LINE_WORDS.plumbingOnly, press: null })
  })

  it('a bid left to a person says so, with the way back', () => {
    const l = line({ state: { kind: 'off', reason: 'opt-out', title: '' } })
    expect(l).toMatchObject({ group: 'left', head: 'Left to you.', line: 'No robot is on this bid.', press: { key: 'back-in', label: 'Let the robot back in' }, bar: null })
  })

  it('a decided bid and a bid with nothing to say draw no line', () => {
    expect(line({ state: { kind: 'none', title: '' } })).toBeNull()
    expect(line({ state: { kind: 'grade', title: '', grade: 'B' } })).toBeNull()
  })
})

describe('robotLine: a robot has it', () => {
  it('names the robot and the time, then the step it is on', () => {
    const r = row({ heartbeat_progress: { step: 'reading', read: '12 of 31 sheets' } as RobotStageRow['heartbeat_progress'] })
    const l = line({ state: WORKING, row: r })!
    expect(l.group).toBe('working')
    expect(l.tone).toBe('blue')
    expect(plainSentence(l.head)).toBe('Robot 2 picked it up at 15:02.')
    expect(plainSentence(l.line).startsWith('Plans: ')).toBe(true)
    expect(l.bar).toEqual(['now', 'todo', 'todo', 'todo', 'todo'])
  })

  it('with no row read yet it still says a robot has it', () => {
    const l = line({ state: WORKING })!
    expect(l.head).toBe('A robot picked it up.')
    expect(l.line).toBe('Plans.')
    expect(l.bar).toEqual(['now', 'todo', 'todo', 'todo', 'todo'])
  })

  it('a robot with no label is a robot', () => {
    const l = line({ state: WORKING, row: row({ key_label: '  ' }) })!
    expect(plainSentence(l.head)).toBe('A robot picked it up at 15:02.')
  })

  it('says the quiet in amber', () => {
    const r = row({ heartbeat_at: '2026-12-08T15:03:00Z', key_last_seen_at: '2026-12-08T15:03:00Z' })
    const l = line({ state: WORKING, row: r })!
    expect(l).toMatchObject({ group: 'working', tone: 'amber', line: ROBOT_LINE_WORDS.wentQuiet })
  })

  it('a blind bid at work draws its steps as the robot passes them', () => {
    const r = row({ read_at: '2026-12-08T15:05:00Z', fixtures_at: '2026-12-08T15:14:00Z', fixtures_found: 8 })
    const l = line({ state: WORKING, row: r })!
    expect(l.group).toBe('working')
    expect(l.bar).toEqual(['done', 'done', 'now', 'todo', 'todo'])
    expect(plainSentence(l.line).startsWith('Takeoff')).toBe(true)
  })
})

describe('robotLine: what waits on her is said first', () => {
  const found = row({ read_at: '2026-12-08T15:05:00Z', fixtures_at: '2026-12-08T15:14:00Z', fixtures_found: 8 })

  it('fixtures found on a bid beside her wait on her check', () => {
    const l = line({ state: WORKING, row: found, beside: true })!
    expect(l).toMatchObject({ group: 'waits', tone: 'amber', head: 'Waits on you.', press: { key: 'check', label: 'Check them to see them' } })
    expect(plainSentence(l.line)).toBe('Counts: 8 fixtures found at 15:14.')
    expect(l.bar).toEqual(['done', 'waiting', 'now', 'todo', 'todo'])
  })

  it('one fixture is one fixture', () => {
    const l = line({ state: WORKING, row: row({ fixtures_at: '2026-12-08T15:14:00Z', fixtures_found: '1' }), beside: true })!
    expect(plainSentence(l.line)).toBe('Counts: 1 fixture found at 15:14.')
  })

  it('they still wait after the seal', () => {
    const l = line({ state: SEALED, row: { ...found, locked_at: '2026-12-08T16:40:00Z' }, beside: true })!
    expect(l.group).toBe('waits')
    expect(l.bar).toEqual(['done', 'waiting', 'done', 'done', 'done'])
  })

  it('her finished check ends the wait', () => {
    const l = line({ state: WORKING, row: found, beside: true, fixturesCheckedAt: '2026-12-08T15:31:00Z' })!
    expect(l.group).toBe('working')
    expect(l.bar).toEqual(['done', 'done', 'now', 'todo', 'todo'])
  })

  it('a blind bid never waits on her check, and neither does a sent one', () => {
    expect(line({ state: WORKING, row: found })!.group).toBe('working')
    expect(line({ state: WORKING, row: found, beside: true, sent: true })!.group).toBe('working')
  })

  it('a robot with a question waits on her answer', () => {
    const one = line({ state: { kind: 'needs', badge: '1', title: '', questions: 1, gaps: [] } })!
    expect(one).toMatchObject({ group: 'waits', tone: 'amber', head: 'The robot has a question.', line: 'It waits for your answer.', press: { key: 'needs', label: 'Answer it' } })
    const three = line({ state: { kind: 'needs', badge: '3', title: '', questions: 3, gaps: [] } })!
    expect(plainSentence(three.head)).toBe('The robot has 3 questions.')
  })
})

describe('robotLine: sealed and scored', () => {
  it('a blind bid sealed says Blind and draws no bar', () => {
    const l = line({ state: SEALED })!
    expect(l.group).toBe('blind')
    expect(plainSentence(l.head)).toBe('Blind. Sealed at 16:40.')
    expect(l.line).toBe('Its number opens once yours has gone out.')
    expect(l.bar).toBeNull()
  })

  it('a bid beside her, checked and sealed, is done with every part drawn', () => {
    const r = row({ fixtures_at: '2026-12-08T15:14:00Z', fixtures_found: 8, locked_at: '2026-12-08T16:40:00Z' })
    const l = line({ state: SEALED, row: r, beside: true, fixturesCheckedAt: '2026-12-08T15:31:00Z' })!
    expect(l.group).toBe('done')
    expect(plainSentence(l.head)).toBe('Sealed at 16:40.')
    expect(l.bar).toEqual(['done', 'done', 'done', 'done', 'done'])
  })

  it('a sealed bid that is sent waits on the bid value', () => {
    const l = line({ state: SEALED, sent: true })!
    expect(l).toMatchObject({ group: 'done', tone: 'green', line: ROBOT_LINE_WORDS.scoresOnValue })
  })

  it('a seal with no stamp is still a seal', () => {
    const l = line({ state: { kind: 'sealed', title: '', lockedAt: null, twinBidNumber: null } })!
    expect(l.head).toBe('Blind. Sealed.')
  })

  it('a scored bid says how far the robot was, with the press to compare', () => {
    const l = line({ state: { kind: 'scored', title: '', deltaPct: -4, twinBidNumber: '901' }, sent: true })!
    expect(l.group).toBe('done')
    expect(l.head).toBe('Scored.')
    expect(plainSentence(l.line)).toMatch(/^The robot was .+ against your number\.$/)
    expect(l.press).toEqual({ key: 'compare', label: 'See it beside yours' })
  })

  it('a scored bid with no figure says the number is open, and with no robot bid offers no press', () => {
    const l = line({ state: { kind: 'scored', title: '', deltaPct: null, twinBidNumber: null }, sent: true })!
    expect(l.line).toBe('The robot’s number is open.')
    expect(l.press).toBeNull()
  })
})

describe('the bar of five', () => {
  it('counts done from the left, and a later stamp carries the earlier steps', () => {
    expect(robotLineStepsDone(row())).toBe(0)
    expect(robotLineStepsDone(row({ read_at: 'x' }))).toBe(1)
    expect(robotLineStepsDone(row({ counted_at: 'x' }))).toBe(3)
    expect(robotLineStepsDone(row({ locked_at: 'x' }))).toBe(5)
  })

  it('a seal fills every part, and no row is a robot on the first step', () => {
    expect(robotLineBar(null, { sealed: true, countsWaiting: false })).toEqual(['done', 'done', 'done', 'done', 'done'])
    expect(robotLineBar(null, { sealed: false, countsWaiting: false })).toEqual(['now', 'todo', 'todo', 'todo', 'todo'])
  })

  it('has five steps, in the card’s order', () => {
    expect([...ROBOT_LINE_STEPS]).toEqual(['plans', 'counts', 'takeoff', 'pricing', 'number'])
  })
})

describe('the chips and the plain line', () => {
  it('counts each state, and skips a bid with no line', () => {
    const lines = [
      line({ state: { kind: 'queued', title: '' } }),
      line({ state: { kind: 'queued', title: '' } }),
      line({ state: WORKING }),
      line({ state: SEALED }),
      line({ state: { kind: 'off', reason: 'opt-out', title: '' } }),
      line({ state: { kind: 'none', title: '' } }),
    ]
    expect(robotLineGroupCounts(lines)).toEqual({ none: 2, working: 1, waits: 0, done: 0, blind: 1, left: 1 })
  })

  it('names every state for its chip', () => {
    expect(ROBOT_LINE_GROUPS.map((g) => ROBOT_LINE_GROUP_WORDS[g])).toEqual(['Not picked up', 'Robot working', 'Waits on you', 'Done', 'Blind', 'Left to you'])
  })

  it('reads as one plain string with no marks in it', () => {
    const l = line({ state: WORKING, row: row({ fixtures_at: '2026-12-08T15:14:00Z', fixtures_found: 8 }), beside: true })!
    expect(robotLinePlain(l)).toBe('Waits on you. Counts: 8 fixtures found at 15:14.')
  })
})

describe('robotLine: the step is not said twice', () => {
  it('names the step alone when the robot’s own word is the step’s name', () => {
    const r = row({ read_at: '2026-12-08T15:06:00Z', fixtures_at: '2026-12-08T15:14:00Z', fixtures_found: 8, counted_at: '2026-12-08T15:16:00Z', heartbeat_stage: 'pricing' })
    const l = line({ state: WORKING, row: r })!
    expect(plainSentence(l.line)).toBe('Pricing.')
  })
})

describe('robotLineTime: a stamp as the line says it', () => {
  const TZ = APP_CALENDAR_TZ
  it('says the time alone on the day itself', () => {
    expect(robotLineTime('2026-12-08T15:02:00Z', NOW, TZ)).toBe('9:02 AM')
  })

  it('names the day when the stamp is from another one', () => {
    expect(robotLineTime('2026-12-07T21:41:00Z', NOW, TZ)).toBe('Mon 3:41 PM')
  })

  it('reads the day in the company’s zone, not the stamp’s', () => {
    // 03:30 UTC on the 9th is still the evening of the 8th in Chicago.
    expect(robotLineTime('2026-12-09T03:30:00Z', NOW, TZ)).toBe('9:30 PM')
  })

  it('answers nothing for a stamp it cannot read', () => {
    expect(robotLineTime('soon', NOW, TZ)).toBe('')
  })
})

describe('robotLineOpens: a press on the words opens what a press on the mark did', () => {
  it('opens the robot’s sheet while a robot may be on the bid', () => {
    expect(robotLineOpens({ kind: 'queued', title: '' }, { sent: false, hasTwin: false })).toBe('status')
    expect(robotLineOpens(WORKING, { sent: false, hasTwin: true })).toBe('status')
    expect(robotLineOpens(SEALED, { sent: true, hasTwin: true })).toBe('status')
  })

  it('opens her bid beside the robot’s once it is scored, or while a robot works a sent bid', () => {
    expect(robotLineOpens({ kind: 'scored', title: '', deltaPct: 4, twinBidNumber: '900' }, { sent: true, hasTwin: true })).toBe('compare')
    expect(robotLineOpens(WORKING, { sent: true, hasTwin: true })).toBe('compare')
    expect(robotLineOpens({ kind: 'scored', title: '', deltaPct: 4, twinBidNumber: null }, { sent: true, hasTwin: false })).toBe('status')
  })

  it('opens what the robot needs, the way back for a bid left to her, and nothing for another trade', () => {
    expect(robotLineOpens({ kind: 'needs', title: '', badge: '?', gaps: [], questions: 1 }, { sent: false, hasTwin: false })).toBe('needs')
    expect(robotLineOpens({ kind: 'off', reason: 'opt-out', title: '' }, { sent: false, hasTwin: false })).toBe('left')
    expect(robotLineOpens({ kind: 'off', reason: 'division', title: '' }, { sent: false, hasTwin: false })).toBeNull()
    expect(robotLineOpens({ kind: 'none', title: '' }, { sent: false, hasTwin: false })).toBeNull()
  })
})

describe('robotLine: a run in steps (punch list #468, step 4)', () => {
  const found = row({ read_at: '2026-12-08T15:05:00Z', fixtures_at: '2026-12-08T15:14:00Z', fixtures_found: 8 })
  const stopped = row({ ...found, fixtures_wait_until: '2026-12-08T19:14:00Z' })

  it('a waiting robot says when it goes on without her check, and is on no step', () => {
    const l = line({ state: WORKING, row: stopped, beside: true, nowMs: NOW })!
    expect(l).toMatchObject({ group: 'waits', tone: 'amber', head: 'Waits on you.' })
    expect(plainSentence(l.line)).toBe('Counts: 8 fixtures found at 15:14. The robot goes on without your check at 19:14.')
    expect(l.bar).toEqual(['done', 'waiting', 'todo', 'todo', 'todo'])
  })

  it('a wait that has run out reads as the next round, not as a time gone by', () => {
    const l = line({ state: WORKING, row: stopped, beside: true, nowMs: Date.parse('2026-12-08T19:20:00Z') })!
    expect(plainSentence(l.line)).toBe('Counts: 8 fixtures found at 15:14. The robot goes on without your check at its next round.')
    expect(robotWaitEndWords(stopped, fmtTime)).toContain('19:14')
    expect(robotWaitEndWords(found, fmtTime)).toBe('')
  })

  it('her check finished and the robot not yet back: it is not quiet, it goes on from her check', () => {
    const silent = { ...stopped, heartbeat_at: '2026-12-08T14:00:00Z', key_last_seen_at: '2026-12-08T14:00:00Z' }
    const l = line({ state: WORKING, row: silent, beside: true, fixturesCheckedAt: '2026-12-08T15:31:00Z', nowMs: NOW })!
    expect(l).toMatchObject({ group: 'working', tone: 'blue', line: ROBOT_LINE_WORDS.goesOnFromCheck, press: null })
    expect(l.bar).toEqual(['done', 'done', 'todo', 'todo', 'todo'])
  })

  it('once it has gone on from her check it is on the next step', () => {
    const on = row({ ...stopped, went_on_at: '2026-12-08T15:40:00Z', went_on_kind: 'checked' })
    const l = line({ state: WORKING, row: on, beside: true, fixturesCheckedAt: '2026-12-08T15:31:00Z', nowMs: NOW })!
    expect(l.group).toBe('working')
    expect(l.bar).toEqual(['done', 'done', 'now', 'todo', 'todo'])
    expect(robotStoppedForCheck(on)).toBe(false)
  })

  it('gone on without her check: nothing waits on her, and Counts is drawn as unchecked to the seal and after', () => {
    const on = row({ ...stopped, went_on_at: '2026-12-08T19:20:00Z', went_on_kind: 'unchecked' })
    const l = line({ state: WORKING, row: on, beside: true, nowMs: NOW })!
    expect(l.group).toBe('working')
    expect(l.bar).toEqual(['done', 'unchecked', 'now', 'todo', 'todo'])
    expect(robotLineBar({ ...on, locked_at: '2026-12-08T20:00:00Z' }, { sealed: true, countsWaiting: false })).toEqual(['done', 'unchecked', 'done', 'done', 'done'])
  })

  it('a run that never stopped, and a sealed one, are not stopped', () => {
    expect(robotStoppedForCheck(found)).toBe(false)
    expect(robotStoppedForCheck(null)).toBe(false)
    expect(robotStoppedForCheck({ ...stopped, locked_at: '2026-12-08T16:40:00Z' })).toBe(false)
    expect(robotStoppedForCheck(stopped)).toBe(true)
  })

  it('a stopped run on a bid no longer beside her says it stopped, in plain words', () => {
    const l = line({ state: WORKING, row: stopped, beside: false, nowMs: NOW })!
    expect(l).toMatchObject({ group: 'working', line: ROBOT_LINE_WORDS.stoppedAtFixtures })
  })
})
