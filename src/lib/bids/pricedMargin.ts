/**
 * The margin a bid was priced at (Burn against the bid, piece 1, v2.5043 — the owner's call of
 * 2026-10-09). The Pricing workbench's strip shows it, (revenue − our cost) ÷ revenue, and since
 * v2.5043 the workbench stamps it on the bid when its own price writes land (`bids.priced_*`, through
 * `stamp_bid_priced_margin`). The stamp freezes once the bid is sent: the margin it went out at.
 * The job's Costs verdict and Bids → Bid Costs → Bid vs actual read it beside the job's burn.
 *
 * Pure: the stamp's inputs off the strip's rows, the gate that says whether a screen may stamp,
 * the row read back, and the words every surface uses.
 */

export type BidPricedMargin = {
  /** 0–100, two decimals, as the server computed it. */
  pct: number
  revenueUsd: number
  costUsd: number
  /**
   * Revenue on priced rows with no takeoff cost: no materials are in their cost, so above 0 the
   * margin reads high. A row may still show a cost per unit from its labor (finding 1068), which is
   * why the words name the takeoff.
   */
  uncostedUsd: number
  /** No labor rate means labor is $0 in the cost, so the margin reads high. */
  rateSet: boolean
  bidVersionId: string | null
  at: string | null
  /** Of the cost, the part that is the GC difficulty lines (punch list #357, PR 4); absent or 0 before v2.7301. */
  difficultyUsd?: number
}

export type PricedMarginStampInput = { revenueUsd: number; costUsd: number; uncostedUsd: number; rateSet: boolean; difficultyUsd?: number }

const round2 = (n: number): number => Math.round(n * 100) / 100
const num = (v: unknown): number | null => {
  if (v == null || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

/**
 * The strip's numbers over SAVED prices only: a pending solve or a price mid-typing is not a price
 * yet. Revenue is every row's saved price × count (alternates included, as the strip adds them);
 * our cost is the workbench's total cost. Null with no priced revenue.
 */
export function pricedMarginStampInput(args: {
  rows: ReadonlyArray<{ unitPrice: number | null | undefined; count: number }>
  totalCost: number
  uncostedRevenue: number
  laborRate: number | null | undefined
  /** The difficulty lines' dollars inside `totalCost` (punch list #357, PR 4); none when absent. */
  difficultyCost?: number
}): PricedMarginStampInput | null {
  const revenue = args.rows.reduce((s, r) => s + (r.unitPrice != null && r.unitPrice > 0 && Number.isFinite(r.count) ? r.unitPrice * r.count : 0), 0)
  if (!(revenue > 0)) return null
  return {
    revenueUsd: round2(revenue),
    costUsd: round2(Math.max(0, Number(args.totalCost) || 0)),
    uncostedUsd: round2(Math.max(0, Number(args.uncostedRevenue) || 0)),
    rateSet: Number(args.laborRate) > 0,
    difficultyUsd: round2(Math.max(0, Number(args.difficultyCost) || 0)),
  }
}

/** The margin the inputs give, 0–100 to two decimals: the server's arithmetic. */
export function pricedMarginPct(i: PricedMarginStampInput): number {
  return round2(((i.revenueUsd - i.costUsd) / i.revenueUsd) * 100)
}

/**
 * Whether this screen may stamp the bid: it is not sent yet, and the workbench is on the price the
 * customer sees (the ★ pricing) of the bid's own GC, not another GC's version and not an add-on
 * alternate. A bid with no versions prices its unsplit base, which is its own.
 */
export function mayStampPricedMargin(args: {
  bidDateSent: string | null | undefined
  viewingPricingId: string | null | undefined
  customerFacingPricingId: string | null | undefined
  bidVersion: { customer_id?: string | null; is_alternate?: boolean | null } | null | undefined
}): boolean {
  if (args.bidDateSent) return false
  if (!args.viewingPricingId || args.viewingPricingId !== args.customerFacingPricingId) return false
  if (args.bidVersion && (args.bidVersion.customer_id || args.bidVersion.is_alternate)) return false
  return true
}

/**
 * What the Pricing tab has on screen for the stamp (refreshed every commit): the strip's numbers over
 * saved prices and whether this screen may stamp. Null with no bid open; `input` null while the
 * workbench cannot derive (no counts, pricing or cost estimate yet).
 */
export function pricedMarginStampOnScreen(args: {
  bid: { id: string; bid_date_sent?: string | null } | null | undefined
  derived: { rows: ReadonlyArray<{ unitPrice: number | null | undefined; count: number }>; totalCost: number; uncostedRevenue: number; rate: number | null | undefined; difficultyCost?: number } | null
  selectedBidVersionId: string | null | undefined
  bidVersions: ReadonlyArray<{ id: string; customer_id?: string | null; is_alternate?: boolean | null }>
  viewingPricingId: string | null | undefined
  customerFacingPricingId: string | null | undefined
}): { bidId: string; bidVersionId: string | null; input: PricedMarginStampInput | null; mayStamp: boolean } | null {
  const bid = args.bid
  if (!bid) return null
  const d = args.derived
  const versionId = args.selectedBidVersionId ?? null
  const version = versionId ? (args.bidVersions.find((v) => v.id === versionId) ?? null) : null
  return {
    bidId: bid.id,
    bidVersionId: versionId,
    input: d ? pricedMarginStampInput({ rows: d.rows, totalCost: d.totalCost, uncostedRevenue: d.uncostedRevenue, laborRate: d.rate, difficultyCost: d.difficultyCost }) : null,
    mayStamp: mayStampPricedMargin({ bidDateSent: bid.bid_date_sent ?? null, viewingPricingId: args.viewingPricingId, customerFacingPricingId: args.customerFacingPricingId, bidVersion: version }),
  }
}

/** A stamp worth writing: the inputs or the version differ from the bid's last stamp, to the cent. */
export function pricedMarginStampDiffers(prev: BidPricedMargin | null, next: PricedMarginStampInput, nextVersionId: string | null): boolean {
  if (!prev) return true
  return (
    round2(prev.revenueUsd) !== next.revenueUsd ||
    round2(prev.costUsd) !== next.costUsd ||
    round2(prev.uncostedUsd) !== next.uncostedUsd ||
    prev.rateSet !== next.rateSet ||
    round2(prev.difficultyUsd ?? 0) !== (next.difficultyUsd ?? 0) ||
    (prev.bidVersionId ?? null) !== (nextVersionId ?? null)
  )
}

/**
 * History's put back and Undo write prices from outside the Pricing tab, and the page reads the bid
 * again in its own time. For this long after one is heard on the open bid, a move in the strip's
 * numbers is taken as that put back landing, and the stamp follows it (finding 1069: after Undo of a
 * Back the prices went back and the line still read the margin of the price that was undone).
 */
export const PRICED_MARGIN_PUT_BACK_WINDOW_MS = 30_000

/** Whether a put back heard at `heardAt` may still be landing at `now`. */
export function putBackStillLanding(heardAt: number | null, now: number): boolean {
  if (heardAt == null) return false
  const since = now - heardAt
  return since >= 0 && since <= PRICED_MARGIN_PUT_BACK_WINDOW_MS
}

/** The stamp's numbers on screen as one word, so the tab can tell when they move. Empty with none. */
export function pricedMarginStampKey(input: PricedMarginStampInput | null | undefined, bidVersionId: string | null | undefined): string {
  if (!input) return ''
  return [input.revenueUsd, input.costUsd, input.uncostedUsd, input.rateSet ? 1 : 0, input.difficultyUsd ?? 0, bidVersionId ?? ''].join('|')
}

/** A `bids` row's `priced_*` columns → the stamp; null when the bid carries none. */
export function parseBidPricedMargin(row: Record<string, unknown> | null | undefined): BidPricedMargin | null {
  if (!row) return null
  const pct = num(row.priced_margin_pct)
  const revenue = num(row.priced_revenue_usd)
  if (pct == null || revenue == null || revenue <= 0) return null
  return {
    pct,
    revenueUsd: revenue,
    costUsd: num(row.priced_cost_usd) ?? 0,
    uncostedUsd: num(row.priced_uncosted_usd) ?? 0,
    rateSet: row.priced_rate_set === true,
    bidVersionId: typeof row.priced_bid_version_id === 'string' ? row.priced_bid_version_id : null,
    at: typeof row.priced_at === 'string' ? row.priced_at : null,
    difficultyUsd: num(row.priced_difficulty_usd) ?? 0,
  }
}

const usd0 = (n: number): string => `$${Math.round(n).toLocaleString('en-US')}`

/** "31%" — whole points, as the strip shows it. */
export function pricedMarginPctWords(m: Pick<BidPricedMargin, 'pct'>): string {
  return `${Math.round(m.pct)}%`
}

/** What makes a stamp read high, in the order to fix it: no labor rate, then revenue on rows with no takeoff cost. */
export function pricedMarginPartialWords(m: Pick<BidPricedMargin, 'rateSet' | 'uncostedUsd'>): string[] {
  const out: string[] = []
  if (!m.rateSet) out.push('no labor rate')
  if (m.uncostedUsd >= 0.5) out.push(`${usd0(m.uncostedUsd)} on rows with no takeoff cost`)
  return out
}

/** "$33,600 cost on $48,700 · no labor rate" — the inputs behind the margin, and why it may read high. */
export function pricedMarginDetailWords(m: BidPricedMargin): string {
  const difficulty = (m.difficultyUsd ?? 0) >= 0.5 ? [`${usd0(m.difficultyUsd ?? 0)} of it difficulty`] : []
  return [`${usd0(m.costUsd)} cost on ${usd0(m.revenueUsd)}`, ...difficulty, ...pricedMarginPartialWords(m)].join(' · ')
}

/**
 * The job's direct margin at completion beside the margin the bid was priced at, in points:
 * "3 pts under the price" / "2 pts over the price" / "on the price". Null without both.
 */
export function pricedVsDirectWords(directMarginPct: number | null | undefined, priced: Pick<BidPricedMargin, 'pct'> | null | undefined): string | null {
  if (directMarginPct == null || !Number.isFinite(directMarginPct) || !priced) return null
  const pts = Math.round(directMarginPct) - Math.round(priced.pct)
  if (pts === 0) return 'on the price'
  return `${Math.abs(pts)} ${Math.abs(pts) === 1 ? 'pt' : 'pts'} ${pts < 0 ? 'under' : 'over'} the price`
}
