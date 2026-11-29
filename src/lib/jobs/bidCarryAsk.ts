/**
 * Types `components/jobs/BidCarryWindow.tsx` draws from, at home under `src/lib` so a hook can name them without
 * reading a component (punch list #434). The component exports them again.
 */
import type { BidSchedule } from '../aiaBidSchedule'
import type { BidStageLine } from '../bids/jobStagesFromBid'
import type { AwardBidBreakdown } from './awardBaseline'
import type { LineBudgetSettings } from './lineBudgets'

export type BidCarryAnswer = { choice: 'stages'; lines: BidStageLine[] } | { choice: 'one' } | { choice: 'zero' } | { choice: 'cancel' }

export type BidCarryAsk = {
  carryValue: number
  /** The bid's agreed value as a number; null when the figure is what the GC was sent. */
  agreedValue: number | null
  bid: { bid_number: string | null; project_name: string | null }
  /** The chosen GC's name, else the bid's. */
  gcName: string | null
  /** The bid's own schedule of values as lines, when it has one. */
  schedule: BidSchedule | null
  /** The bid's breakdown, for each stage's hours. */
  breakdown: AwardBidBreakdown | null
  /** The customer's kind, which picks the chip that starts lit. */
  customerType: string | null
  settings: LineBudgetSettings
  /**
   * `split` = a job that already exists on one line (PR 4): the stages take that line's place, so
   * the window offers the stages or nothing, and says the job saves with them.
   */
  mode?: 'new' | 'split'
  /** In `split` mode: the name of the line the stages take the place of. */
  lineName?: string
}
