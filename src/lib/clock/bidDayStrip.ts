/**
 * A day's bids as a strip in the day's cell of People → Hours, and their count in the week's total (punch list #488,
 * to-dos/hours-grid-day-bids). The strip is one block a kept bid, in the colour the bid has on the day's labels and
 * bar (`bidDayColorOrder`), and it says no word in the cell: the hours stay what is read. Only a day whose list was
 * kept has a strip. The app does not guess a day's bids. Pure.
 */

import { bidDayColorOrder, bidDayCountWords, type BidDayKeptRow } from './bidDayLabels'

/** A cell is 88 points wide: past this many blocks a block is too thin to tell from its neighbour. */
export const STRIP_BLOCKS_SHOWN = 8

/** A block says which bid and in what colour, and nothing of what was done: the day's labels say that. */
export type BidDayStripBlock = { bidId: string; color: string }

export type BidDayStrip = {
  /** Every kept bid of the day, in the day's order. */
  bidIds: string[]
  /** The blocks to draw: the first `STRIP_BLOCKS_SHOWN` of the day. */
  blocks: BidDayStripBlock[]
  /** What a hover or a press says, the words a session on the office job says in its job's place: 'Bids · 3'. */
  words: string
}

/** A day's strip from its kept rows. Null when the day kept no bid, so the cell draws as it always has. */
export function buildBidDayStrip(rows: readonly BidDayKeptRow[]): BidDayStrip | null {
  const ordered = bidDayColorOrder(rows)
  if (ordered.length === 0) return null
  return {
    bidIds: ordered.map((o) => o.row.bidId),
    blocks: ordered.slice(0, STRIP_BLOCKS_SHOWN).map((o) => ({ bidId: o.row.bidId, color: o.color })),
    words: bidDayCountWords(ordered.length),
  }
}

/**
 * How many bids a person's week holds: each bid once, however many of the week's days kept it. So the week's line
 * can be less than its strips added up, the way the office job's row counts on My time's week detail.
 */
export function bidWeekCount(days: ReadonlyArray<BidDayStrip | null | undefined>): number {
  const bids = new Set<string>()
  for (const day of days) for (const id of day?.bidIds ?? []) bids.add(id)
  return bids.size
}

/** The muted line under a week's total: '1 bid', '5 bids'. '' for a week that kept no list, which draws no line. */
export function bidWeekWords(count: number): string {
  if (!(count > 0)) return ''
  return count === 1 ? '1 bid' : `${count} bids`
}

/** What the week's line says on hover. */
export function bidWeekTitle(count: number): string {
  if (!(count > 0)) return ''
  return count === 1
    ? '1 bid on the days of this week whose list was kept'
    : `${count} different bids on the days of this week whose list was kept`
}
