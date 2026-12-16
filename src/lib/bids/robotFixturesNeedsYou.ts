/**
 * The Dashboard's line for a step that is ready (punch list #468, step 3; to-dos/robots-bid-alongside/README.md,
 * *Where and how it is offered*, place 4): *The robot found 8 fixtures on Ridgeway medical office. Check them to
 * see them.* One line under Needs you, for the bid's own estimator.
 *
 * It asks the same question the robot's line asks (`robotFixturesWait`): the bid is beside her, its fixtures
 * are found, her check is not finished and the bid has not gone out. So the Dashboard and the Bid Board never
 * disagree, and the line goes the moment she finishes her check. Pure.
 */
import { checkMinutes } from './robotFixturesCheck'
import { robotFixturesWait } from './robotLine'
import type { RobotStageRow } from './robotStage'

export type RobotFixturesWaitBid = { bidId: string; bidNumber: string | null; project: string | null; found: number; foundAt: string }
export type RobotFixturesWaiting = { count: number; first: RobotFixturesWaitBid | null }

export const ROBOT_FIXTURES_WAIT_ACTION = 'Check them'

/** A bid of hers set Beside me, where Beside me is offered. The caller has already asked both. */
export type RobotFixturesWaitSource = { id: string; bid_number?: string | number | null; project_name?: string | null; bid_date_sent?: string | null }

/** Which of her bids wait on her check, the one that has waited longest first. */
export function robotFixturesWaiting(bids: readonly RobotFixturesWaitSource[], rows: readonly RobotStageRow[], checkedByBid: ReadonlyMap<string, string>): RobotFixturesWaiting {
  const waiting: RobotFixturesWaitBid[] = []
  for (const bid of bids) {
    const row = rows.find((r) => r.bid_id === bid.id)
    if (!row || row.run_status === 'void' || !row.fixtures_at) continue
    const checked = checkedByBid.get(bid.id) ?? null
    // Her check counts for the fixtures on the bid now: a newer read than her check waits on her again.
    const fixturesCheckedAt = checked && Date.parse(checked) >= Date.parse(row.fixtures_at) ? checked : null
    if (!robotFixturesWait({ beside: true, sent: !!bid.bid_date_sent, row, fixturesCheckedAt })) continue
    const found = Number(row.fixtures_found)
    waiting.push({ bidId: bid.id, bidNumber: bid.bid_number == null ? null : String(bid.bid_number), project: bid.project_name?.trim() || null, found: Number.isFinite(found) ? found : 0, foundAt: row.fixtures_at })
  }
  waiting.sort((a, b) => Date.parse(a.foundAt) - Date.parse(b.foundAt))
  return { count: waiting.length, first: waiting[0] ?? null }
}

function bidName(b: RobotFixturesWaitBid): string {
  return b.project ?? `b${b.bidNumber ?? '?'}`
}

/** The line's words. What she gets and what it costs, as the shut side of the check says them. */
export function robotFixturesWaitWords(w: RobotFixturesWaiting): { title: string; detail: string } {
  const first = w.first
  if (!first) return { title: '', detail: '' }
  const m = checkMinutes(first.found)
  const minutes = `About ${m} ${m === 1 ? 'minute' : 'minutes'}.`
  if (w.count === 1) {
    return { title: `The robot found ${first.found} ${first.found === 1 ? 'fixture' : 'fixtures'} on ${bidName(first)}`, detail: `Check them to see them. ${minutes}` }
  }
  return { title: `The robot found fixtures on ${w.count} bids`, detail: `Check them to see them. The first is ${bidName(first)}. ${minutes}` }
}

/** The three sentences on the shut side of a check, until her first check is done. */
export const ROBOT_FIRST_TIME_WORDS = ['A robot has done this step too.', 'You see its work by checking it, a row at a time.', 'What you fix, it keeps.'] as const
export const ROBOT_FIRST_TIME_LINK = 'How this works'
/** The guide's own section on the check. `robotFixturesNeedsYou.test.ts` holds the heading to this anchor. */
export const ROBOT_FIRST_TIME_GUIDE = '/help/let-the-robots-shadow-a-bid#check-the-robot-s-fixtures-on-a-test-bid'
