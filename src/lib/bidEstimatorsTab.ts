/**
 * Bids → Estimators: the search and Cost mode's dollars. Who is on the page and what a day went to are in
 * `src/lib/bids/estimatorWeek.ts`. Pure.
 */

/**
 * Compact dollar formatter for the Estimators tab Cost mode chip — `30000` → `"30k"`,
 * `1500` → `"2k"` (rounded), `0` → `"0k"`. Negative values get a leading `-`.
 * Below $1,000 the value is shown with a single decimal (`"0.5k"`) so non-zero rows
 * never collapse to `"0k"` and disappear visually.
 */
export function formatBidValueK(dollars: number): string {
  if (!Number.isFinite(dollars)) return '0k'
  if (dollars === 0) return '0k'
  const sign = dollars < 0 ? '-' : ''
  const abs = Math.abs(dollars)
  const k = abs / 1000
  if (abs < 1000) {
    const rounded = Math.round(k * 10) / 10
    return `${sign}${rounded}k`
  }
  return `${sign}${Math.round(k).toLocaleString('en-US')}k`
}

/**
 * One cost-mode chip suffix appended to a cell line when Cost mode is on:
 *   - bid value missing / non-finite / null → `{ kind: 'missing' }` → render "no bid value" in red.
 *   - bid value present → `{ kind: 'value', scaled, total }` → render `"{scaled}k | {total}k"`.
 *
 * `pctOfBidAllTime` is the per-cell share of the bid's whole hours (0..100 or null).
 * When the percentage is null we treat scaled as 0 (no team total to scale against);
 * the right-hand total still renders so the cost mode is informative.
 */
export type BidEstimatorsCostModeChip =
  | { kind: 'missing' }
  | { kind: 'value'; scaledDollars: number; totalDollars: number }

export function buildBidEstimatorsCostModeChip(
  bidValueDollars: number | null | undefined,
  pctOfBidAllTime: number | null,
): BidEstimatorsCostModeChip {
  if (bidValueDollars == null || !Number.isFinite(bidValueDollars)) {
    return { kind: 'missing' }
  }
  const pct = pctOfBidAllTime == null || !Number.isFinite(pctOfBidAllTime) ? 0 : pctOfBidAllTime
  const scaled = bidValueDollars * (pct / 100)
  return { kind: 'value', scaledDollars: scaled, totalDollars: bidValueDollars }
}

/**
 * Searchable fields for a single bid on the Estimators tab. `ledgerLabel` is the
 * fully-formatted prefix + number string (e.g. `"BE249"` / `"B412"`), so search
 * matches against `"BE"`, `"BE2"`, `"249"`, etc.
 */
export type BidEstimatorsSearchFields = {
  ledgerLabel: string
  bidNumber: string | null
  projectName: string | null
  gcBuilderName: string | null
}

/** Normalizes a raw user search query: trims and lowercases. Empty when whitespace-only. */
export function normalizeBidEstimatorsSearchQuery(raw: string | null | undefined): string {
  if (typeof raw !== 'string') return ''
  return raw.trim().toLowerCase()
}

/**
 * Case-insensitive substring match across a bid's searchable fields. An empty
 * normalized query returns `true` (no filter applied) so callers can use this
 * predicate uniformly without branching first.
 */
export function bidEstimatorsBidMatchesSearch(
  query: string,
  fields: BidEstimatorsSearchFields,
): boolean {
  const q = query.trim().toLowerCase()
  if (q === '') return true
  const haystacks: Array<string | null | undefined> = [
    fields.ledgerLabel,
    fields.bidNumber,
    fields.projectName,
    fields.gcBuilderName,
  ]
  for (const h of haystacks) {
    if (typeof h !== 'string') continue
    if (h.toLowerCase().includes(q)) return true
  }
  return false
}
