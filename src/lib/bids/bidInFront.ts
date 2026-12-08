/**
 * The bid in front (punch list #445, the bids of the day). The Bids page keeps the open bid in the address
 * (`/bids?tab=pricing&bidId=…`), so the beat that says "this person was at work on this bid" reads it from there.
 * The Bid window, which the Bid Board and Followup open, keeps none, so the Bids page reports its bid (punch list
 * #469, call W1). A tab pressed on the page drops the bid from the address too, so the page reports the bid open on
 * its tab as well (finding 1034, `bidOpenOnBidsPage`). Pure but for that one kept value.
 */

/** The bid a page has in front, and the Bids tab it is open on ('' when the address names none). */
export type BidInFront = { bidId: string; tab: string }

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const TAB_RE = /[^a-z0-9_-]/g

/** The bid the address has in front, or null: only the Bids page counts, and only a whole bid id. */
export function bidInFrontFromLocation(pathname: string, search: string): BidInFront | null {
  const first = (pathname ?? '').split('/').filter(Boolean)[0] ?? ''
  if (first.toLowerCase() !== 'bids') return null
  let bidId = ''
  let tab = ''
  try {
    const params = new URLSearchParams(search ?? '')
    bidId = (params.get('bidId') ?? '').trim()
    tab = (params.get('tab') ?? '').trim().toLowerCase().replace(TAB_RE, '').slice(0, 40)
  } catch {
    return null
  }
  if (!UUID_RE.test(bidId)) return null
  return { bidId: bidId.toLowerCase(), tab }
}

// ---------- The bid whose window is open (punch list #469, call W1) ----------

/**
 * The Bid Board and Followup open a bid in the Bid window, which keeps no bid in the address. So the Bids page says
 * which bid its window has open, and the beat reads it here. One value for the tab: a browser tab draws one Bids page.
 */
let windowFront: BidInFront | null = null
const windowListeners = new Set<() => void>()

/** The Bids page's word: the bid its window has open and the tab it is on, or null once the window is shut. */
export function setBidWindowInFront(front: { bidId: string; tab: string } | null): void {
  const next = front && UUID_RE.test(front.bidId) ? { bidId: front.bidId.toLowerCase(), tab: (front.tab ?? '').trim().toLowerCase().replace(TAB_RE, '').slice(0, 40) } : null
  if (bidInFrontKey(next) === bidInFrontKey(windowFront)) return
  windowFront = next
  for (const l of windowListeners) l()
}

/** The Bids tabs a bid is worked on under its own name: the bid open on one of them is the bid in front. */
export const BID_WORK_TABS = ['counts', 'takeoffs', 'labor', 'pricing'] as const

/**
 * The bid the Bids page has open, for its word to the beat (finding 1034): the Bid window's while it is open, else the
 * bid open on the tab in front, where that tab is one a bid is worked on. A press on a tab drops the bid from the
 * address on purpose (v2.2043) and the bid stays open under its name, so the address alone lost the time on Takeoffs
 * and Labor. Null where the page has no bid open: the Bid Board with no window, or a tab that holds none.
 */
export function bidOpenOnBidsPage(f: { windowBidId: string | null | undefined; activeTab: string; onTab: Partial<Record<(typeof BID_WORK_TABS)[number], string | null | undefined>> }): { bidId: string; tab: string } | null {
  if (f.windowBidId) return { bidId: f.windowBidId, tab: f.activeTab }
  const tab = BID_WORK_TABS.find((t) => t === f.activeTab)
  const bidId = tab ? f.onTab[tab] : null
  return bidId ? { bidId, tab: f.activeTab } : null
}

export function bidWindowInFront(): BidInFront | null {
  return windowFront
}

export function subscribeBidWindowInFront(listener: () => void): () => void {
  windowListeners.add(listener)
  return () => windowListeners.delete(listener)
}

/**
 * The bid in front for the beat: the address's when it names one, else the open window's while the Bids page is the
 * page. A window's word left behind by a page that is gone counts for nothing.
 */
export function bidInFrontOf(pathname: string, search: string, window: BidInFront | null): BidInFront | null {
  const fromAddress = bidInFrontFromLocation(pathname, search)
  if (fromAddress) return fromAddress
  const first = (pathname ?? '').split('/').filter(Boolean)[0] ?? ''
  return first.toLowerCase() === 'bids' ? window : null
}

/** One string for a bid in front, so an effect can key on it: '' for none. */
export function bidInFrontKey(front: BidInFront | null): string {
  return front ? `${front.bidId}:${front.tab}` : ''
}

/** A person counts as at work on the bid for this long after their last press, key or scroll. */
export const BID_BEAT_IDLE_MS = 5 * 60_000

/** True while the last sign of the person is fresh enough for a beat to count. */
export function isAtWork(lastInputAt: number, now: number): boolean {
  return now - lastInputAt <= BID_BEAT_IDLE_MS
}

/**
 * The seconds one stretch adds, or 0 for none. A stretch runs from `startedAt` to `now` on one bid. It counts only
 * up to the idle limit past the last sign of the person, never more than a minute, and nothing under five seconds:
 * a glance at a bid on the way to another is not work on it.
 */
export function beatSeconds(startedAt: number, lastInputAt: number, now: number): number {
  const end = Math.min(now, lastInputAt + BID_BEAT_IDLE_MS)
  const ms = end - startedAt
  if (ms < 5_000) return 0
  return Math.min(60, Math.round(ms / 1000))
}
