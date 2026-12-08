import { describe, expect, it } from 'vitest'
import { buildRobotStage, type RobotStageRow } from './robotStage'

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

describe('the stage: what the app knows of a bid and its robot', () => {
  it('keeps fixtures closed until the run is sealed, even with a pull', () => {
    const counting = buildRobotStage({ ...base, read_at: '2026-10-30T19:08:00Z', fixtures_at: '2026-10-30T19:40:00Z', fixtures_found: 23, fixtures_sure: 21 }, { bid_date_sent: null })
    expect(counting.fixturesOpen).toBe(false)
    expect(counting.sealed).toBe(false)
    expect(counting.fixturesFound).toBe(23)
  })
  it('opens them once sealed, and counts what she took and set aside', () => {
    const sealed = buildRobotStage({ ...base, fixtures_at: '2026-10-30T19:40:00Z', fixtures_found: '23', fixtures_sure: 21, fixtures_taken: 15, fixtures_set_aside: 2, locked_at: '2026-10-30T19:41:00Z', assisted_at: '2026-10-31T14:00:00Z' }, { bid_date_sent: null })
    expect(sealed).toMatchObject({ fixturesOpen: true, sealed: true, fixturesFound: 23, fixturesSure: 21, fixturesTaken: 15, fixturesSetAside: 2, assisted: true, sent: false, scored: false, void: false })
  })
  it('a sealed run with no fixtures list opens nothing', () => {
    expect(buildRobotStage({ ...base, locked_at: '2026-10-30T19:41:00Z' }, { bid_date_sent: null }).fixturesOpen).toBe(false)
  })
  it('sent, scored and void', () => {
    const scored = buildRobotStage({ ...base, locked_at: '2026-10-30T19:41:00Z', scored_at: '2026-11-04T16:00:00Z' }, { bid_date_sent: '2026-11-04' }, 0)
    expect(scored).toMatchObject({ sent: true, scored: true })
    expect(buildRobotStage({ ...base, run_status: 'void' }, { bid_date_sent: null }).void).toBe(true)
  })
})
