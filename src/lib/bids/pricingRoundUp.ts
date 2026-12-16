import { effectiveOrderIncrement, orderIncrementIsFeet, parseOrderIncrement, parseTypedOrderIncrement, type OrderIncrement, type OrderIncrementFields } from '../materials/orderIncrement'
import { summarizeOrderRoundingFromDbRows, type RoughLineDbRow } from './takeoffOrderRounding'
import { impliedUnitPrice } from './workbenchCellSolve'

export type PipeLine = RoughLineDbRow & { id: string; part_id: string; count_row_id: string }
export type PipePart = OrderIncrementFields & { id: string; name: string; part_types: OrderIncrementFields | null }
export type PipeGroup = { part: PipePart; lines: PipeLine[] }

// Keep the takeoff snapshot ahead of any later catalog change. Mixed snapshots
// use the engine's largest increment until the estimator chooses a single rule.
export function pipeDefaults({ part, lines }: PipeGroup) {
  const rules = lines.map(parseOrderIncrement)
  const saved = rules.reduce<OrderIncrement | null>((best, next) => next && next.increment > (best?.increment ?? 0) ? next : best, null)
  const rule = saved ?? effectiveOrderIncrement(part, part.part_types).value
  const mixed = rules.some(r => r?.increment !== saved?.increment || r?.unit !== saved?.unit)
  const pieces = rules.some(r => r && !orderIncrementIsFeet(r.unit)) || (rule && !orderIncrementIsFeet(rule.unit))
  return { rule, mixed, pieces }
}

export function stickLength(text: string) {
  // order_increment is numeric(12,4). Reject a value that would change on save.
  return /^(?:\d{1,8}(?:\.\d{0,4})?|\.\d{1,4})$/.test(text.trim()) ? parseTypedOrderIncrement(text) : null
}

export function pipeOrder(
  group: PipeGroup | null, counts: ReadonlyMap<string, number>, rowId: string, rule: OrderIncrement,
) {
  // The stand-in exists only in the calculator. Never persist a placeholder part.
  const partId = group?.part.id ?? 'preview'
  const lines = group?.lines ?? [{ part_id: partId, count_row_id: rowId, quantity: 1, unit_price: 0 }]
  if (!lines.length || lines.some(l => !(Number(counts.get(l.count_row_id)) > 0))) return null
  const proposed = lines.map(l => ({ ...l, order_increment: rule.increment, order_increment_unit: rule.unit }))
  const order = summarizeOrderRoundingFromDbRows(proposed, counts).byPartId.get(partId)
  if (!order) return null
  const current = summarizeOrderRoundingFromDbRows(lines, counts).extraCost
  const rows = new Set(lines.map(l => l.count_row_id))
  return {
    ...order, rows: rows.size, costChange: order.extraCost - current,
    singleRun: rows.size === 1 && rows.has(rowId) && Math.abs(order.needed - Number(counts.get(rowId))) < 1e-7,
  }
}

// Workbench saves a cent-rounded rate against installed feet. Show its actual
// extended amount before applying. Never feed a previously adjusted rate back in.
export function pipeSale(rate: string, ordered: number, installed: number) {
  if (!/^\d+(?:\.\d{0,2})?$/.test(rate.trim()) || !(Number(rate) > 0)) return null
  const unit = impliedUnitPrice('revenue', String(Number(rate) * ordered), installed, 0)
  return unit != null && Number.isFinite(unit) && unit > 0 ? { unit, total: unit * installed } : null
}
