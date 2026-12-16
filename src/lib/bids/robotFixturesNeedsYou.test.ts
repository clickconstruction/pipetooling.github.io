import { describe, expect, it } from 'vitest'
import { plainWordsFailures } from '../plainWords'
import type { RobotStageRow } from './robotStage'
import { readFileSync } from 'node:fs'
import { headingAnchor } from '../helpGuideAnchors'
import { ROBOT_FIRST_TIME_GUIDE, ROBOT_FIRST_TIME_WORDS, robotFixturesWaitWords, robotFixturesWaiting } from './robotFixturesNeedsYou'

const row = (bidId: string, over: Partial<RobotStageRow> = {}): RobotStageRow => ({
  bid_id: bidId, shell_bid_id: `s-${bidId}`, shell_bid_number: '652', run_status: 'open', claimed_at: '2026-12-08T15:02:00Z', plans_filed: true,
  read_at: '2026-12-08T15:08:00Z', counted_at: null, priced_at: null, locked_at: null, scored_at: null, questions_at: null,
  heartbeat_at: null, heartbeat_state: 'working', heartbeat_stage: null, heartbeat_progress: null, heartbeat_is_round: true, key_label: null, key_last_seen_at: null, median_minutes: null,
  fixtures_at: '2026-12-08T15:14:00Z', fixtures_found: 8, ...over,
})
const bids = [
  { id: 'a', bid_number: 9001, project_name: 'ZZ Test Ridgeway medical office', bid_date_sent: null },
  { id: 'b', bid_number: 9002, project_name: ' ', bid_date_sent: null },
]

describe('the Dashboard’s line for fixtures that wait on her check', () => {
  it('counts a bid whose fixtures are found and not checked, the longest wait first', () => {
    const w = robotFixturesWaiting(bids, [row('a'), row('b', { fixtures_at: '2026-12-08T14:00:00Z', fixtures_found: '3' })], new Map())
    expect(w.count).toBe(2)
    expect(w.first).toMatchObject({ bidId: 'b', bidNumber: '9002', project: null, found: 3 })
  })

  it('leaves out a bid with no run, a void run, no fixtures yet, a finished check and a bid that has gone out', () => {
    expect(robotFixturesWaiting(bids, [], new Map()).count).toBe(0)
    expect(robotFixturesWaiting(bids, [row('a', { run_status: 'void' }), row('b', { fixtures_at: null })], new Map()).count).toBe(0)
    expect(robotFixturesWaiting(bids, [row('a')], new Map([['a', '2026-12-08T15:31:00Z']])).count).toBe(0)
    expect(robotFixturesWaiting([{ ...bids[0]!, bid_date_sent: '2026-12-08' }], [row('a')], new Map()).count).toBe(0)
  })

  it('a newer read than her check waits on her again, and a sealed run still waits', () => {
    expect(robotFixturesWaiting(bids, [row('a')], new Map([['a', '2026-12-08T15:00:00Z']])).count).toBe(1)
    expect(robotFixturesWaiting(bids, [row('a', { locked_at: '2026-12-08T15:50:00Z' })], new Map()).count).toBe(1)
  })

  it('says what she gets and what it costs', () => {
    const one = robotFixturesWaitWords(robotFixturesWaiting(bids, [row('a')], new Map()))
    expect(one.title).toBe('The robot found 8 fixtures on ZZ Test Ridgeway medical office')
    expect(one.detail).toBe('Check them to see them. About 3 minutes.')
    const single = robotFixturesWaitWords(robotFixturesWaiting(bids, [row('b', { fixtures_found: 1 })], new Map()))
    expect(single.title).toBe('The robot found 1 fixture on b9002')
    expect(single.detail).toBe('Check them to see them. About 1 minute.')
    const two = robotFixturesWaitWords(robotFixturesWaiting(bids, [row('a'), row('b', { fixtures_at: '2026-12-08T15:20:00Z' })], new Map()))
    expect(two.title).toBe('The robot found fixtures on 2 bids')
    expect(two.detail).toBe('Check them to see them. The first is ZZ Test Ridgeway medical office. About 3 minutes.')
    for (const s of [one.detail, two.detail, `${one.title}.`, `${two.title}.`, ...ROBOT_FIRST_TIME_WORDS]) expect(plainWordsFailures(s), s).toEqual([])
  })

  it('the first time’s link lands on a heading the guide has', () => {
    const [path, anchor] = ROBOT_FIRST_TIME_GUIDE.split('#')
    const guide = readFileSync(new URL(`../../content/help/${path!.replace('/help/', '')}.md`, import.meta.url), 'utf8')
    const anchors = guide.split('\n').filter((l) => l.startsWith('## ')).map((l) => headingAnchor(l.slice(3)))
    expect(anchors).toContain(anchor)
  })
})
