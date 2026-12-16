import { formatCurrency } from '../format'
import { val } from '../valuesInPlace'
import type { StorageLike } from './workbenchPreviewStash'

/**
 * Bids → Pricing, the price she opened at (punch list #508, PR 3).
 *
 * The solver's drafts are not written until Apply, so before Apply the way back is free: drop the
 * drafts. After Apply the old prices are gone from the screen. This is what keeps them: at the
 * first solve on a price, or at Apply when no solve of this sitting made one, the Workbench keeps
 * each row's own typed price as it stood, with the total and the margin it came to. After Apply,
 * **↩ Back to $…** writes those back, one History action.
 *
 * It is kept on the device, per price, beside the drafts' own stash, and for the same reason: it is
 * her working state on this computer, not part of the bid. It is dropped when she goes back, when
 * she drops drafts that were never applied, and when the bid is sent.
 *
 * What is kept is each row's OVERRIDE, not its price: the price typed on the row, or null when the
 * row had none of its own and read its price from the book (or had no price). Writing a null back
 * clears the typed price, so the row reads the book again, exactly as it did.
 *
 * Pure but for the two storage calls, which swallow a browser's refusal as the drafts' stash does.
 */

const KEY_PREFIX = 'bids_wb_opening_v1:'

export type OpeningPrice = {
  /** Each row's own typed unit price when the price was opened, by count-row id. null = none of its own. */
  overrides: Record<string, number | null>
  /** The price's total then. */
  revenue: number
  /** Its margin on the costed rows of the solve's scope then, 1 to 95. null when none had a price. */
  costedPct: number | null
  /** Epoch ms it was kept. */
  at: number
  /** An Apply has written over it. Until then, dropping the drafts is the whole way back. */
  applied: boolean
}

export function openingPriceKey(pricingVersionId: string): string {
  return `${KEY_PREFIX}${pricingVersionId}`
}

/** The kept opening price for one price, or null when absent or not readable. */
export function readOpeningPrice(storage: StorageLike, pricingVersionId: string): OpeningPrice | null {
  let raw: string | null
  try {
    raw = storage.getItem(openingPriceKey(pricingVersionId))
  } catch {
    return null
  }
  if (!raw) return null
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return null
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null
  const p = parsed as { overrides?: unknown; revenue?: unknown; costedPct?: unknown; at?: unknown; applied?: unknown }
  if (typeof p.overrides !== 'object' || p.overrides === null || Array.isArray(p.overrides)) return null
  if (typeof p.revenue !== 'number' || !Number.isFinite(p.revenue)) return null
  const overrides: Record<string, number | null> = {}
  for (const [rowId, value] of Object.entries(p.overrides)) {
    if (value === null || (typeof value === 'number' && Number.isFinite(value))) overrides[rowId] = value
  }
  if (Object.keys(overrides).length === 0) return null
  return {
    overrides,
    revenue: p.revenue,
    costedPct: typeof p.costedPct === 'number' && Number.isFinite(p.costedPct) ? p.costedPct : null,
    at: typeof p.at === 'number' && Number.isFinite(p.at) ? p.at : 0,
    applied: p.applied === true,
  }
}

/** Keep one price's opening price, or drop it with null. */
export function writeOpeningPrice(storage: StorageLike, pricingVersionId: string, opening: OpeningPrice | null): void {
  try {
    if (opening == null || Object.keys(opening.overrides).length === 0) storage.removeItem(openingPriceKey(pricingVersionId))
    else storage.setItem(openingPriceKey(pricingVersionId), JSON.stringify(opening))
  } catch {
    // The opening price still lives in state for this sitting.
  }
}

/** A row as the way back reads it now. */
export type OpeningRowNow = {
  id: string
  /** The row's own typed unit price now, null when it has none. */
  override: number | null
  /** A price counts for the row now, its own or the book's. */
  priced: boolean
  /** The solver never moves it and Back never writes it: a fixed price or a percent rule. */
  held: boolean
}

export type OpeningBackPlan = {
  /** The rows to write, each back to the typed price it had (null clears it). */
  writes: Array<{ id: string; value: number | null }>
  /** Rows priced now that the bid did not have when the price was opened. They keep their prices. */
  addedSince: number
}

/**
 * What Back would write: every kept row that is still on the bid, is not held, and whose own
 * typed price differs from the one kept. A kept row since removed from the counts is skipped.
 */
export function openingBackPlan(opening: OpeningPrice, rows: readonly OpeningRowNow[]): OpeningBackPlan {
  const writes: OpeningBackPlan['writes'] = []
  let addedSince = 0
  for (const r of rows) {
    if (!(r.id in opening.overrides)) {
      if (r.priced && !r.held) addedSince += 1
      continue
    }
    if (r.held) continue
    const kept = opening.overrides[r.id] ?? null
    if (kept !== r.override) writes.push({ id: r.id, value: kept })
  }
  return { writes, addedSince }
}

/** The way back is on offer: an Apply wrote over the opening price, and going back would change something. */
export function openingBackOffered(opening: OpeningPrice | null, plan: OpeningBackPlan | null): opening is OpeningPrice {
  return opening != null && opening.applied && plan != null && plan.writes.length > 0
}

const whole = (amount: number) => `$${Math.round(amount).toLocaleString('en-US')}`
const prices = (n: number) => `${n} ${n === 1 ? 'price' : 'prices'}`

/** The line under the controls after Apply, each value marked: Applied. · You opened this price at $80,000.00 · 60% on costed rows */
export function openingAppliedLine(opening: OpeningPrice): string[] {
  return [
    'Applied.',
    `You opened this price at ${val('amount', `$${formatCurrency(opening.revenue)}`)}`,
    ...(opening.costedPct != null ? [`${val('pct', `${opening.costedPct}%`)} on costed rows`] : []),
  ]
}

/** What the press says on hover after Apply: it writes, and History can take it back. */
export function openingBackTitle(opening: OpeningPrice, plan: OpeningBackPlan): string {
  return `Writes ${prices(plan.writes.length)} back to where this price opened, $${formatCurrency(opening.revenue)}. History keeps it as one line you can undo.`
}

/** The toast after Apply: 24 prices applied. The price is now $70,000. */
export function appliedToast(written: number, revenueNow: number): string {
  return `${prices(written)} applied. The price is now ${whole(revenueNow)}.`
}

/** The toast after Back: 24 prices put back. The price is $80,000 again. 2 rows added since keep their prices. */
export function backToast(written: number, opening: OpeningPrice, addedSince: number): string {
  const added = addedSince > 0 ? ` ${addedSince} ${addedSince === 1 ? 'row' : 'rows'} added since ${addedSince === 1 ? 'keeps its price' : 'keep their prices'}.` : ''
  return `${prices(written)} put back. The price is ${whole(opening.revenue)} again.${added}`
}
