import { scopeWorkbenchRows, type WorkbenchSolveScope } from './workbenchSolveScope'

/**
 * Bids → Pricing, the solver ring's margin box and its "or total" field (punch list #508, PR 1).
 *
 * The box is "margin on the costed rows": the rows in the solve's scope that carry a cost, with
 * their share of the overhead. Three rules live here, away from the screen:
 *
 * 1. Where the box opens: at the bid's own margin on those rows, never at a fixed number, so her
 *    first step moves the price a point and not to wherever a default sat.
 * 2. What a change in the box is: a step (the box's own arrows, an arrow key, the wheel) solves at
 *    once, and typed digits wait for a short pause, so a 6 on the way to 60 is never solved.
 * 3. What "or total" reads: the live total of the scope, unless she is typing in it or has typed a
 *    total that nothing has moved since.
 *
 * Pure. It holds no state and reads no clock.
 */

/** The box with no costed price to read: the old fixed opening. */
export const MARGIN_BOX_DEFAULT = 45
export const MARGIN_BOX_MIN = 1
export const MARGIN_BOX_MAX = 95
/** How long typed digits wait before they solve. */
export const MARGIN_BOX_PAUSE_MS = 600

/** What the box reads off a row: its cost, its scope tag and what it is worth on screen right now. */
export type MarginBoxRow = { id: string; rowCost: number; group_tag: string | null; revenue: number }

/** A margin as the box holds it: a whole number from 1 to 95. */
export function holdMarginPct(n: number): number {
  return Math.min(MARGIN_BOX_MAX, Math.max(MARGIN_BOX_MIN, Math.round(n)))
}

/**
 * The margin the scope's costed rows sit at: (their revenue − their cost with its overhead) / their
 * revenue, as the box holds it. null when no costed row in the scope has revenue, where there is
 * no margin to read and the box opens at `MARGIN_BOX_DEFAULT`.
 */
export function openingMarginPct(
  rows: readonly MarginBoxRow[],
  scope: WorkbenchSolveScope,
  alternateTags: readonly string[],
  overheadAll: number,
): number | null {
  const scoped = scopeWorkbenchRows(rows, scope, alternateTags, overheadAll)
  const costedRevenue = scoped.rows.reduce((s, r) => s + (r.rowCost > 0 && r.revenue > 0 ? r.revenue : 0), 0)
  if (!(costedRevenue > 0)) return null
  const cost = scoped.fixtureCost + scoped.overhead
  return holdMarginPct(((costedRevenue - cost) / costedRevenue) * 100)
}

/** The scope's total as it stands on screen: every row in it, costed or not. */
export function scopeLiveTotal(rows: readonly MarginBoxRow[], scope: WorkbenchSolveScope, alternateTags: readonly string[]): number {
  return scopeWorkbenchRows(rows, scope, alternateTags, 0).rows.reduce((s, r) => s + (r.revenue > 0 ? r.revenue : 0), 0)
}

/** The box's text as a margin, held to 1 to 95. Empty or a word is no margin yet. */
export function parseMarginBox(raw: string): number | null {
  const t = raw.trim()
  if (t === '') return null
  const n = Number(t)
  return Number.isFinite(n) ? holdMarginPct(n) : null
}

/**
 * A change in the box: a step or typing. `lastKey` is the key pressed since the last change, null
 * when none was (the box's own arrows, the wheel). `inputType` is the browser's word for the edit
 * where it gives one. An arrow key is a step whatever the browser calls it, an insert or a delete is
 * typing (a browser's "replacement" is its word for its own arrows), and any other key is typing.
 */
export function marginChangeKind(inputType: string | undefined, lastKey: string | null): 'step' | 'typed' {
  if (lastKey === 'ArrowUp' || lastKey === 'ArrowDown') return 'step'
  if (inputType && inputType !== 'insertReplacementText' && /^(insert|delete)/.test(inputType)) return 'typed'
  return lastKey == null ? 'step' : 'typed'
}

/** A total as "or total" writes it: whole dollars with commas, and nothing for no total. */
export function liveTotalText(total: number): string {
  return total > 0 ? Math.round(total).toLocaleString('en-US') : ''
}

/** What she typed in "or total", and the live total the field read when she typed it. */
export type TypedTotal = { text: string; live: string }

/** Her typed total still stands: she is in the field, or nothing has moved the total since she typed. */
export function typedTotalStands(typed: TypedTotal | null, live: string, focused: boolean): typed is TypedTotal {
  return typed != null && (focused || typed.live === live)
}

/** The field's text: her typing while it stands, else the live total. */
export function targetTotalShown(typed: TypedTotal | null, live: string, focused: boolean): string {
  return typedTotalStands(typed, live, focused) ? typed.text : live
}
