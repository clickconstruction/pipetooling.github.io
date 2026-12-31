import { calendarYmdInAppTzFromIso } from '../../utils/dateUtils'
import type { ShadowRunRow } from './shadowStory'

export const priceStrategies = [
  'Standard',
  'Competitive',
  'Relationship',
  'Capacity premium',
  'Risk premium',
  'Intentionally high',
  'Courtesy bid',
  'Other',
] as const
export type Strategy = (typeof priceStrategies)[number]
export type Adjustment = 'Amount' | 'Percent' | 'Final price'
export type DecisionInput = {
  bid_id: string
  bid_version_id: string | null
  previous_sent_on: string | null
  pricing_id: string
  price_name: string
  strategy: Strategy
  reason: string
  grid_amount: number
  target_amount: number
}
export type PriceDecision = DecisionInput & { id: string; recorded_at: string; recorded_by: string | null }
export const canReadDecisions = (role?: string | null) =>
  ['dev', 'master_technician', 'assistant', 'controller', 'estimator'].includes(role ?? '')
export const cents = (n: number) => Math.round(n * 100)
export function priceTarget(grid: number, mode: Adjustment, value: string) {
  const raw = value.trim().replace(/^\$/, '')
  if (!/^[-+]?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(raw)) return null
  const n = Number(raw.replace(/,/g, ''))
  const total = cents(mode === 'Final price' ? n : mode === 'Percent' ? grid * (1 + n / 100) : grid + n)
  return Number.isSafeInteger(total) && total > 0 && total < 10000000000 ? total / 100 : null
}
export type DecisionSummary = Pick<
  PriceDecision,
  'bid_id' | 'previous_sent_on' | 'strategy' | 'recorded_at' | 'target_amount'
>
// Insights measure actual board values. An unsent draft, a later revisit or a mismatched target
// is not evidence for an outcome. Only the sent day is available on a legacy board row.
export function matchingStrategy(list: DecisionSummary[], sent: string | null, amount: number | null) {
  if (!sent || !amount) return null
  const snapshot = list.find(
    (d) =>
      (!d.previous_sent_on || d.previous_sent_on < sent.slice(0, 10)) &&
      calendarYmdInAppTzFromIso(d.recorded_at) <= sent.slice(0, 10),
  )
  return snapshot && cents(snapshot.target_amount) === cents(amount) ? snapshot.strategy : null
}
// Keep reference ids authoritative, even if a project was renamed or a number reused.
// Legacy runs can only join on a nonempty exact bid number. Never query a robot price book.
export function comparisons(rows: ShadowRunRow[], bid: { id: string; bid_number: string | null }, revealed: boolean) {
  return rows
    .filter((r) =>
      r.reference_bid_id
        ? r.reference_bid_id === bid.id
        : !!bid.bid_number?.trim() && r.reference_bid_number?.trim() === bid.bid_number.trim(),
    )
    .map((r) => {
      const show = revealed && r.status === 'scored' && r.locked_total != null
      return {
        id: r.id,
        number: r.shadow_bid_number,
        axis: r.axis,
        when: r.scored_at ?? r.created_at,
        amount: show ? r.locked_total : null,
        reference: show ? r.reference_value : null,
        basis: r.reference_kind === 'best_effort' ? 'best effort' : 'sent price',
      }
    })
}
