/**
 * The stage: what the app knows of a bid's standing with the robots, from the `robot_progress()` row (its
 * fixture columns since v2.6180) and the bid's sent date. Facts only since punch list #468, step 3: the seven
 * stops and their sentence left for the six steps of `robotSteps.ts`, which the Counts head and the robot's
 * sheet draw.
 *
 * On a bid left blind the fixtures open once the run is sealed (the owner's pick, 2026-10-30), the same gate
 * the Plans panel's *Ask the robot to look* uses. A bid beside her opens them by her check (`checkStage`).
 */
import type { RobotProgressRow } from './robotProgress'

/** The `robot_progress()` row with the fixture columns of v2.6180; absent on a row read by an older client. */
export type RobotStageRow = RobotProgressRow & {
  fixtures_at?: string | null
  fixtures_found?: number | string | null
  fixtures_sure?: number | string | null
  fixtures_taken?: number | string | null
  fixtures_set_aside?: number | string | null
  assisted_at?: string | null
  /** A run in steps (punch list #468, step 4): the end of the robot's wait for her check of its fixtures. */
  fixtures_wait_until?: string | null
  /** When the robot went on after its fixtures, and how: from her check, or without it. */
  went_on_at?: string | null
  went_on_kind?: string | null
}

export type RobotStage = {
  fixturesOpen: boolean
  fixturesFound: number
  fixturesSure: number
  fixturesTaken: number
  fixturesSetAside: number
  assisted: boolean
  sealed: boolean
  sent: boolean
  scored: boolean
  void: boolean
}

function n(v: number | string | null | undefined): number {
  const x = v == null ? 0 : Number(v)
  return Number.isFinite(x) ? x : 0
}

/** `nowMs` is read by nothing since the stops left. It stays so no caller has to change. */
export function buildRobotStage(row: RobotStageRow, bid: { bid_date_sent: string | null | undefined }, _nowMs?: number): RobotStage {
  const sealed = !!row.locked_at
  return {
    fixturesOpen: !!row.fixtures_at && sealed,
    fixturesFound: n(row.fixtures_found),
    fixturesSure: n(row.fixtures_sure),
    fixturesTaken: n(row.fixtures_taken),
    fixturesSetAside: n(row.fixtures_set_aside),
    assisted: !!row.assisted_at,
    sealed,
    sent: !!bid.bid_date_sent,
    scored: !!row.scored_at,
    void: row.run_status === 'void',
  }
}
