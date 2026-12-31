import { describe, expect, it } from 'vitest'
import { plainWordsFailures } from '../plainWords'
import { plainSentence } from '../valuesInPlace'
import { robotLineBar } from './robotLine'
import type { RobotStageRow } from './robotStage'
import { ROBOT_STEPS, robotSteps, robotStepsYou, type RobotStepsInput } from './robotSteps'

const base: RobotStageRow = {
  bid_id: 'b1',
  shell_bid_id: 's1',
  shell_bid_number: '652',
  run_status: 'open',
  claimed_at: '2026-10-30T18:52:00Z',
  plans_filed: true,
  read_at: null,
  counted_at: null,
  priced_at: null,
  locked_at: null,
  scored_at: null,
  questions_at: null,
  heartbeat_at: '2026-10-30T19:58:00Z',
  heartbeat_state: 'working',
  heartbeat_stage: null,
  heartbeat_progress: null,
  heartbeat_is_round: true,
  key_label: null,
  key_last_seen_at: null,
  median_minutes: null,
}
const fmtTime = (iso: string) => iso.slice(11, 16)
const found: RobotStageRow = { ...base, read_at: '2026-10-30T19:08:00Z', fixtures_at: '2026-10-30T19:14:00Z', fixtures_found: 8, fixtures_sure: 7 }
const sealedRow: RobotStageRow = { ...found, counted_at: '2026-10-30T19:30:00Z', priced_at: '2026-10-30T19:40:00Z', locked_at: '2026-10-30T19:41:00Z' }
const stoppedRow: RobotStageRow = { ...found, fixtures_wait_until: '2026-10-30T23:14:00Z' }
const wentOnChecked: RobotStageRow = { ...stoppedRow, went_on_at: '2026-10-30T19:40:00Z', went_on_kind: 'checked' }
const wentOnUnchecked: RobotStageRow = { ...stoppedRow, went_on_at: '2026-10-30T23:20:00Z', went_on_kind: 'unchecked' }
const you = { plans: true, counts: true, takeoff: false, pricing: false, number: false, sent: false }
const build = (over: Partial<RobotStepsInput>) => robotSteps({ row: base, beside: false, sent: false, you, fmtTime, ...over })
const robotOf = (s: ReturnType<typeof robotSteps>, key: string) => plainSentence(s.steps.find((x) => x.key === key)!.robot)
const youOf = (s: ReturnType<typeof robotSteps>, key: string) => s.steps.find((x) => x.key === key)!.you

describe('a bid’s steps, with the robot under each', () => {
  it('is six boxes in order, and Labor is the one no robot does', () => {
    const s = build({})
    expect(s.steps.map((x) => x.key)).toEqual([...ROBOT_STEPS])
    expect(s.steps.map((x) => x.label)).toEqual(['Plans', 'Counts', 'Takeoff', 'Labor', 'Pricing', 'The number'])
    const labor = s.steps[3]!
    expect(labor).toMatchObject({ part: 'none', you: null, robot: 'No robot does this step today.', on: false })
  })

  it('takes the robot’s part of each box from the bar, so the line and the boxes agree', () => {
    for (const [row, sealed, waiting] of [[base, false, false], [found, false, true], [sealedRow, true, false]] as const) {
      const s = build({ row, beside: waiting })
      const bar = robotLineBar(row, { sealed, countsWaiting: waiting })
      expect(s.steps.filter((x) => x.key !== 'labor').map((x) => x.part)).toEqual(bar)
    }
  })

  it('a run just picked up reads the set, and the rest wait in order', () => {
    const s = build({})
    expect(robotOf(s, 'plans')).toBe('Reading the set.')
    expect(robotOf(s, 'counts')).toBe('Waits on Plans.')
    expect(robotOf(s, 'takeoff')).toBe('Waits on Counts.')
    expect(robotOf(s, 'pricing')).toBe('Waits on Takeoff.')
    expect(robotOf(s, 'number')).toBe('Waits on Pricing.')
    expect(s.on).toBe('plans')
    expect(s.inline).toBe('Robot · on Plans')
    expect(build({ row: { ...base, plans_filed: false } }).inline).toBe('Robot · waiting for plans')
    expect(robotOf(build({ row: { ...base, plans_filed: false } }), 'plans')).toBe('Waits for the plans.')
  })

  it('on a bid beside her, fixtures found and not checked wait on her', () => {
    const s = build({ row: found, beside: true })
    expect(s.waiting).toBe(true)
    expect(s.on).toBe('counts')
    expect(robotOf(s, 'plans')).toBe('Read the set at 19:08.')
    expect(robotOf(s, 'counts')).toBe('Found 8 fixtures at 19:14. Check them to see them.')
    expect(robotOf(s, 'takeoff')).toBe('On it now.')
    expect(s.inline).toBe('Robot · 8 fixtures to check')
    expect(plainSentence(s.note!.words)).toBe('You see them by checking them. About 3 minutes.')
    expect(s.note!.press).toBe('Check the robot’s fixtures')
  })

  it('her finished check is said on the Counts box, and a newer read waits on her again', () => {
    const checked = build({ row: found, beside: true, fixturesCheckedAt: '2026-10-30T19:31:00Z' })
    expect(checked.waiting).toBe(false)
    expect(robotOf(checked, 'counts')).toBe('Found 8 fixtures at 19:14. Checked by you at 19:31.')
    expect(checked.on).toBe('takeoff')
    const stale = build({ row: found, beside: true, fixturesCheckedAt: '2026-10-30T19:00:00Z' })
    expect(stale.waiting).toBe(true)
  })

  it('a blind bid at work says where the robot is and asks nothing of her', () => {
    const s = build({ row: found })
    expect(s.waiting).toBe(false)
    expect(robotOf(s, 'counts')).toBe('Found 8 fixtures at 19:14.')
    expect(s.note).toBeNull()
    expect(s.inline).toBe('Robot · on Takeoff')
    expect(build({ row: found, quiet: true }).inline).toBe('Robot · went quiet')
    expect(robotOf(build({ row: found, quiet: true }), 'takeoff')).toBe('Went quiet. Another round picks it up within ten minutes.')
  })

  it('a sealed run says its seal, and what she may do with its fixtures', () => {
    const s = build({ row: sealedRow, fixturesOpen: true })
    expect(robotOf(s, 'takeoff')).toBe('Done at 19:30.')
    expect(robotOf(s, 'pricing')).toBe('Done at 19:40.')
    expect(robotOf(s, 'number')).toBe('Sealed at 19:41. It opens once yours has gone out.')
    expect(s.on).toBeNull()
    expect(s.inline).toBe('Robot · fixtures ready · 8')
    expect(plainSentence(s.note!.words)).toBe('The robot’s fixtures are ready. 8 found, 7 sure. You can add the ones you want to your count.')
    expect(s.note!.press).toBe('Review them')
    const taken = build({ row: { ...sealedRow, fixtures_taken: 5, fixtures_set_aside: 2 }, fixturesOpen: true })
    expect(taken.inline).toBe('Robot · 5 of 8 fixtures on your count')
    expect(plainSentence(taken.note!.words)).toBe('You took 5 of the robot’s 8 fixtures. 2 are set aside.')
    expect(taken.note!.press).toBe('Open the list')
    const bare = build({ row: { ...base, read_at: '2026-10-30T19:08:00Z', locked_at: '2026-10-30T19:41:00Z' } })
    expect(robotOf(bare, 'counts')).toBe('Done, with no fixtures list.')
    expect(bare.inline).toBe('Robot · sealed, no fixtures list')
    expect(bare.note!.press).toBeNull()
  })

  it('sent and scored', () => {
    const sent = build({ row: sealedRow, sent: true, you: { ...you, sent: true } })
    expect(robotOf(sent, 'number')).toBe('Sealed at 19:41. It scores once your bid value is on record.')
    expect(sent.inline).toBe('Robot · sent, score pending')
    expect(sent.note).toBeNull()
    expect(youOf(sent, 'number')).toBe('Sent.')
    const scored = build({ row: { ...sealedRow, scored_at: '2026-11-04T16:00:00Z' }, sent: true })
    expect(robotOf(scored, 'number')).toBe('Sealed at 19:41. Scored.')
    expect(scored.inline).toBe('Robot · scored')
  })

  it('says her standing from the bid and its facts, and nothing while a fact is read', () => {
    const facts = { hasRfq: false, hasCounts: true, hasTakeoffLines: false, hasPriceAssignments: null, hasRoom: false }
    const mine = robotStepsYou({ drive_link: ' ', plans_link: 'https://example.com/plans', bid_value: 0, bid_date_sent: null }, facts)
    expect(mine).toEqual({ plans: true, counts: true, takeoff: false, pricing: null, number: false, sent: false })
    const s = build({ you: mine })
    expect(youOf(s, 'plans')).toBe('Filed.')
    expect(youOf(s, 'counts')).toBe('Started.')
    expect(youOf(s, 'takeoff')).toBe('Not started.')
    expect(youOf(s, 'pricing')).toBeNull()
    expect(youOf(s, 'number')).toBe('Not set.')
    expect(robotStepsYou({ bid_value: 125000 }, undefined)).toMatchObject({ plans: false, counts: null, number: true })
    expect(youOf(build({ you: null }), 'plans')).toBeNull()
  })

  it('every sentence reads plain', () => {
    const rows = [base, { ...base, plans_filed: false }, found, sealedRow, { ...sealedRow, fixtures_taken: 5, fixtures_set_aside: 1 }, { ...sealedRow, scored_at: '2026-11-04T16:00:00Z' }, stoppedRow, wentOnChecked, wentOnUnchecked]
    for (const row of rows) {
      for (const beside of [true, false]) {
        for (const sent of [true, false]) {
          const s = build({ row, beside, sent, fixturesOpen: true, quiet: beside })
          for (const step of s.steps) {
            expect(plainWordsFailures(plainSentence(step.robot)), step.robot).toEqual([])
            if (step.you) expect(plainWordsFailures(step.you), step.you).toEqual([])
          }
          if (s.note) expect(plainWordsFailures(plainSentence(s.note.words)), s.note.words).toEqual([])
        }
      }
    }
  })
})

describe('a run in steps (punch list #468, step 4)', () => {
  const NOW = Date.parse('2026-10-30T19:20:00Z')

  it('a waiting robot says when it goes on, and the takeoff waits on Counts', () => {
    const s = build({ row: stoppedRow, beside: true, nowMs: NOW })
    expect(s.waiting).toBe(true)
    expect(robotOf(s, 'counts')).toBe('Found 8 fixtures at 19:14. Check them to see them. The robot goes on without your check at 23:14.')
    expect(robotOf(s, 'takeoff')).toBe('Waits on Counts.')
    expect(s.steps.find((x) => x.key === 'takeoff')!.part).toBe('todo')
    expect(s.inline).toBe('Robot · 8 fixtures to check')
  })

  it('her check finished and the robot not yet back: it goes on from her check at its next round, and is not quiet', () => {
    const s = build({ row: stoppedRow, beside: true, fixturesCheckedAt: '2026-10-30T19:31:00Z', quiet: true, nowMs: NOW })
    expect(s.waiting).toBe(false)
    expect(robotOf(s, 'counts')).toBe('Found 8 fixtures at 19:14. It continues with its own counts. Your corrections stay in review.')
    expect(robotOf(s, 'takeoff')).toBe('Waits on Counts.')
    expect(s.inline).toBe('Robot · goes on at its next round')
    expect(s.on).toBeNull()
  })

  it('gone on from her check: Counts says so, and the takeoff is under way', () => {
    const s = build({ row: wentOnChecked, beside: true, fixturesCheckedAt: '2026-10-30T19:31:00Z', nowMs: NOW })
    expect(robotOf(s, 'counts')).toBe('Found 8 fixtures at 19:14. Continued after your check at 19:40.')
    expect(robotOf(s, 'takeoff')).toBe('On it now.')
    expect(s.steps.find((x) => x.key === 'counts')!.part).toBe('done')
  })

  it('gone on without her check: nothing waits on her, Counts is unchecked, and a check now still teaches', () => {
    const s = build({ row: wentOnUnchecked, beside: true, nowMs: NOW })
    expect(s.waiting).toBe(false)
    expect(robotOf(s, 'counts')).toBe('Found 8 fixtures at 19:14. Went on without your check at 23:20.')
    expect(s.steps.find((x) => x.key === 'counts')!.part).toBe('unchecked')
    expect(s.note).toEqual({ words: 'The robot went on without your check. A check you finish now still teaches it.', press: 'Check the robot’s fixtures' })
    expect(build({ row: wentOnUnchecked, beside: true, fixturesCheckedAt: '2026-10-30T23:40:00Z', nowMs: NOW }).note).toBeNull()
    expect(build({ row: wentOnUnchecked, beside: false, nowMs: NOW }).note).toBeNull()
  })
})
