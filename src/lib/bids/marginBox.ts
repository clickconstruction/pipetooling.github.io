import { formatCurrency } from '../format'
import { val } from '../valuesInPlace'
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
 *    once, and typed digits wait for a short pause, so a 6 on the way to 60 is never solved. One
 *    digit alone is never solved by the pause, however long it sits: Enter or leaving the box
 *    solves it.
 * 3. What "or total" reads: the live total of the scope, unless she is typing in it or has typed a
 *    total that nothing has moved since.
 *
 * PR 2 adds the words that say where the price stands: the line under the controls, and the press
 * that drops the drafts, named for the price it goes back to.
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
 * Whether the pause may solve what is typed in the box. One digit alone never is: it may be the
 * first digit of a margin still on its way, and a pause cannot tell a slow hand from a finished
 * one (finding 1067: a 6 left two seconds solved the bid at 6%). Two digits or more are a margin.
 * Enter and leaving the box do not ask this: they solve whatever margin the box holds.
 */
export function marginPauseSolves(raw: string): boolean {
  if (parseMarginBox(raw) == null) return false
  return (raw.match(/\d/g) ?? []).length >= 2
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

// ---------- Where the price stands (PR 2) ----------

/** The press that drops the drafts, named in whole dollars for the saved price it goes back to. */
export function backToLabel(savedRevenue: number): string {
  return `↩ Back to $${Math.round(savedRevenue).toLocaleString('en-US')}`
}

/** What the press says on hover: nothing was saved, so going back writes nothing. */
export function backToTitle(savedRevenue: number): string {
  return `Drop the drafts. Nothing was saved, so the price is $${formatCurrency(savedRevenue)} as before.`
}

/** The kinds of value the line marks. */
export type MarginBoxLineKind = 'amount' | 'pct' | 'count'

export type MarginBoxLineInput = {
  /** The solver's drafts are on screen. */
  drafts: boolean
  /** The price as saved: the whole bid's revenue with no draft counted. */
  savedRevenue: number
  /** The saved margin on the costed rows of the solve's scope, 1 to 95. null when none has a price. */
  savedCostedPct: number | null
  /** The saved margin on the whole bid, 0 to 1. null with no revenue or no cost. */
  savedWholeMargin: number | null
  /** How many rows carry a cost. */
  costedRows: number
}

/**
 * The line under the solver's controls, one fact a piece, each value marked with `val`:
 *  - as opened: This price is $80,000.00 · 60% on the 24 costed rows · 75% on the whole bid
 *  - under drafts: Drafts. Nothing is saved yet. · You started at $80,000.00 · 60% on costed rows
 *  - no costed row: No row has a cost yet, so there is nothing to solve.
 */
export function marginBoxLine(i: MarginBoxLineInput): string[] {
  if (i.costedRows <= 0) return ['No row has a cost yet, so there is nothing to solve.']
  const amount = val('amount', `$${formatCurrency(i.savedRevenue)}`)
  const costed = i.savedCostedPct != null ? val('pct', `${i.savedCostedPct}%`) : null
  if (i.drafts) {
    return ['Drafts. Nothing is saved yet.', `You started at ${amount}`, ...(costed ? [`${costed} on costed rows`] : [])]
  }
  const whole = i.savedWholeMargin != null ? val('pct', `${Math.round(i.savedWholeMargin * 100)}%`) : null
  return [
    `This price is ${amount}`,
    ...(costed ? [`${costed} on the ${val('count', String(i.costedRows))} costed ${i.costedRows === 1 ? 'row' : 'rows'}`] : []),
    ...(whole ? [`${whole} on the whole bid`] : []),
  ]
}
