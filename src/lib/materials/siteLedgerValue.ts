/**
 * A site's ledger value (v2.9127): the site's Worth times a multiplier the office sets, with the
 * reason for it in words.
 *
 * Worth is what the material on site cost, at the price of one for each row (`siteWorth.ts`). The
 * ledger value is the office's own working figure beside it. It is worked out here, after the
 * Worth total, and nowhere else: `sitePriceLookup` never reads the multiplier, so a line short at
 * a count is still priced at the price of one.
 *
 * Each answer is a row of `on_site_multipliers`, kept for the site. The newest answer is the one
 * read, and deleting it lets the one before it stand again.
 *
 * Pure: the rows and the Worth come in, the figure and its words go out.
 */

/** One answer about a site's multiplier. */
export type SiteMultiplier = {
  id: string
  /** Worth times this is the ledger value. */
  multiplier: number
  /** Why this number, in the words of the person who set it. */
  why: string
  byName: string
  /** When it was set, an ISO instant. */
  at: string
}

export const MULTIPLIER_MIN = 0.01
export const MULTIPLIER_MAX = 20
export const WHY_MAX_CHARS = 300

/** The answer the site reads: the newest. Null when nobody has set one. */
export function latestMultiplier(rows: ReadonlyArray<SiteMultiplier>): SiteMultiplier | null {
  let best: SiteMultiplier | null = null
  for (const r of rows) if (!best || r.at > best.at || (r.at === best.at && r.id > best.id)) best = r
  return best
}

/** Worth times the multiplier, to the cent. Null when either is missing: a figure is never made of a guess. */
export function ledgerValue(known: number | null | undefined, multiplier: number | null | undefined): number | null {
  if (known == null || multiplier == null || !Number.isFinite(known) || !Number.isFinite(multiplier)) return null
  return Math.round(known * multiplier * 100) / 100
}

/** The multiplier as the screen prints it: `3`, `2.5`, `1.25`. Never `3.00`. */
export function multiplierText(multiplier: number): string {
  return String(Math.round(multiplier * 100) / 100)
}

/** Why a typed multiplier cannot be kept, or null. */
export function multiplierCheck(draft: string): string | null {
  const text = draft.trim()
  if (text === '') return 'Type a number.'
  const n = Number(text)
  if (!Number.isFinite(n)) return 'Type a number, such as 3 or 2.5.'
  if (n < MULTIPLIER_MIN) return 'The multiplier is above 0.'
  if (n > MULTIPLIER_MAX) return `The multiplier is at most ${MULTIPLIER_MAX}.`
  if (Math.round(n * 100) / 100 !== n) return 'Use at most two places after the point.'
  return null
}

/** Why a typed reason cannot be kept, or null. A number with no reason is not kept. */
export function whyCheck(draft: string): string | null {
  const text = draft.trim()
  if (text === '') return 'Say why in a few words.'
  if (text.length > WHY_MAX_CHARS) return `Keep the reason under ${WHY_MAX_CHARS} characters.`
  return null
}

/**
 * What the tile is still waiting on, or null (finding 800): the site's boxes, which Worth is counted from, or the
 * multiplier's own read. While either is out the tile draws `READING_BIG` and never *Not set* or a site with no price.
 */
export type LedgerValueReading = 'boxes' | 'multiplier' | null
export const READING_BIG = 'Reading…'
export function ledgerValueReading(input: { boxesReading: boolean; multiplierRead: boolean }): LedgerValueReading {
  return input.boxesReading ? 'boxes' : input.multiplierRead ? null : 'multiplier'
}

/**
 * The line under the figure. With no multiplier it says what fills the tile; with no price on the site it says
 * that Worth comes first. Otherwise it is the reason, as it was written.
 */
export function ledgerValueNote(input: { hasMultiplier: boolean; pricedLines: number; canSet: boolean; why: string; reading?: LedgerValueReading }): string {
  // While the boxes are read no count is known yet, so the tile never says a site has no price (finding 800).
  if (input.reading === 'boxes') return 'The boxes are still being read.'
  if (input.reading === 'multiplier') return 'The multiplier is still being read.'
  if (!input.hasMultiplier) return input.canSet ? 'Worth times a multiplier you set for this site.' : 'A dev or a controller sets the multiplier for this site.'
  if (input.pricedLines === 0) return 'Nothing on this site has a price yet, so there is no Worth to multiply.'
  return input.why
}
