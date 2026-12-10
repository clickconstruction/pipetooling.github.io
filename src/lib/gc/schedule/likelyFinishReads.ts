/**
 * A likely finish (punch list #505, PR 3): what the screens hand the kernel, so the project's card and the Schedule
 * window read one range. `likelyFinish` decides everything. This file only says what it is given: the waits the
 * card's state does not carry, no daily log until #495 opens it, the newest My finish date and the trades' record.
 * Pure: rows in, the reading and a few words out.
 */
import type { FinishCall } from '../../jobMode/finishCall'
import type { GcProject, GcState } from '../types'
import { shortDate } from '../words'
import { likelyFinish, type FinishWord, type LikelyFinish, type LikelyFinishMore, type TradeRecord } from './likelyFinish'

/** What a screen read for one project beside the board's own state. */
export interface LikelyReads {
  /** What the work waits on, where the state's project does not carry it (the card reads the ring's state). */
  waits?: NonNullable<GcProject['waits']>
  said?: FinishWord | null
  record?: TradeRecord[]
}

/**
 * The newest My finish date across a project's own-crew jobs (the builder's call 4, answered 2026-12-10). My finish
 * date is kept by Job Mode job and a GC project has no one job, so it reads every job its own-crew trades are linked
 * to. Null: no linked job, or nobody has said a day.
 */
export function newestFinishWord(jobIds: readonly string[], byJob: ReadonlyMap<string, readonly FinishCall[]>): FinishWord | null {
  let newest: FinishCall | null = null
  for (const id of jobIds) {
    for (const call of byJob.get(id) ?? []) if (!newest || call.createdAt > newest.createdAt) newest = call
  }
  if (!newest) return null
  return { on: newest.finishOn, name: (newest.userName ?? '').trim() || 'The crew' }
}

/**
 * The likely finish as every reader gets it. The daily log is left out for everyone until #495 opens it (the
 * builder's call 5), so the weather is read from the schedule's own weather moves and a dev reads the same range.
 */
export function likelyFinishFor(state: GcState, project: GcProject, reads: LikelyReads = {}): LikelyFinish | null {
  const more: LikelyFinishMore = { ...(reads.said ? { said: reads.said } : {}), ...(reads.record ? { record: reads.record } : {}) }
  return likelyFinish(state, { ...project, dailyLogs: [], ...(reads.waits ? { waits: reads.waits } : {}) }, more)
}

/** The measure's head in the Schedule window: the range as its value, and where it sits against the contract's day. */
export function likelyMeasure(likely: LikelyFinish): { value: string; chip: string; tone: 'green' | 'amber' | 'grey' } {
  if (likely.kind === 'early') return { value: 'Too early', chip: `${likely.weeks} of ${likely.needs} verified weeks`, tone: 'grey' }
  const value = likely.from === likely.to ? shortDate(likely.to) : `${shortDate(likely.from)} to ${shortDate(likely.to)}`
  if (!likely.contract) return { value, chip: 'no contract day', tone: 'grey' }
  // A range past the contract's day is a forecast, not a fact: amber, as the card's Watch is. Red stays the Projected finish's.
  if (likely.contract.against === 'inside') return { value, chip: 'inside the contract', tone: 'green' }
  return { value, chip: likely.contract.against === 'past' ? 'past the contract' : 'reaches past the contract', tone: 'amber' }
}

/**
 * The reason the card's chip reads Watch on a job that is on its plan (the owner's pick, 2026-12-08: a range past
 * the contract's day reads Watch). Null: the range sits inside the contract's day, or it is too early to read one.
 */
export function likelyWatchWords(likely: LikelyFinish | null | undefined): string | null {
  if (!likely || likely.kind !== 'range' || !likely.watch || !likely.contract) return null
  // The days are in the card's next line, so the reason names none.
  return likely.contract.against === 'past' ? "Its record puts the finish past the contract's day." : "Its record may put the finish past the contract's day."
}
