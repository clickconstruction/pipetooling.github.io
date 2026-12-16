/**
 * The head's count tiles, in words (punch list #208, the owner's pick A). The Development page drew
 * these inline. The Development window on the Bids page draws the same tiles, so the words live here
 * and the two cannot read differently. Pure: the counts come from `headCounts`, the fifth tile's other
 * face from `unbilledTileWords`, the keys the reader may see from `countKeysFor`.
 */
import { pluralNoun } from '../batchWords'
import type { CountKey } from './countCards'
import type { HeadCounts } from './overview'
import { countKeysFor, type DevelopmentDoor } from './readDoor'

/** One tile: its cap, its value, the line under it and its tone. `DevelopmentCounts` takes it as it is. */
export type CountTile = { key: CountKey; cap: string; value: string | number; sub: string; tone?: 'amber' | 'green' }

export function buildCountTiles(args: {
  counts: HeadCounts
  /** The fifth tile when no bill is open and money is still to come (`unbilledTileWords`), or null. */
  unbilled: { cap: string; value: string; sub: string } | null
  door: DevelopmentDoor
  money: (n: number) => string
  /** The change orders' tile (`changeOrderTileWords`), or null on a site where none needs a person or waits. */
  changeOrders?: { cap: string; value: string; sub: string; tone?: 'amber' } | null
}): CountTile[] {
  const { counts, unbilled, money } = args
  const keys = countKeysFor(args.door)
  const tiles: CountTile[] = [
    { key: 'waiting', cap: 'Waiting', tone: counts.waiting.count ? 'amber' : undefined, value: counts.waiting.count ? `${counts.waiting.count} ${pluralNoun('question', counts.waiting.count)}` : 'Nothing', sub: counts.waiting.count ? `oldest ${counts.waiting.oldestAgeDays ?? 0} ${counts.waiting.oldestAgeDays === 1 ? 'day' : 'days'}` : 'on the office' },
    ...(args.changeOrders ? [{ key: 'changeOrders' as const, ...args.changeOrders }] : []),
    { key: 'bids', cap: 'Bids', value: counts.bids.total, sub: `${counts.bids.sent} sent · ${counts.bids.undecided} undecided${counts.bids.archived ? ` · ${counts.bids.archived} archived` : ''}` },
    { key: 'jobs', cap: 'Jobs', value: counts.jobs.total, sub: `${counts.jobs.open} open · ${counts.jobs.working} working` },
    { key: 'bidUndecided', cap: 'Bid, undecided', value: money(counts.bidUndecidedUsd), sub: counts.bids.undecided ? `${counts.bids.undecided} ${pluralNoun('bid', counts.bids.undecided)}` : counts.bids.archived ? 'none in play' : 'every bid is decided' },
    unbilled
      ? { key: 'openOnBills', cap: unbilled.cap, tone: 'amber', value: unbilled.value, sub: unbilled.sub }
      : { key: 'openOnBills', cap: 'Open on bills', tone: counts.openOnBillsUsd ? 'green' : undefined, value: money(counts.openOnBillsUsd), sub: counts.openOnBillsUsd ? 'billed, not yet paid' : 'nothing unpaid' },
  ]
  return tiles.filter((t) => keys.includes(t.key))
}
