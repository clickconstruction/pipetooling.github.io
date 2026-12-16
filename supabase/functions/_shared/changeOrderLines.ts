/**
 * Lives under `_shared` beside `changeOrderBridge.ts`, which reads it, so the dev seat's `plan_change_order` reads the
 * same rules by path (v2.9502); the app reads it through `src/lib/bidDocuments/changeOrderLines.ts`, which exports it again.
 *
 * The cost lines of the Bids change-order form: an item, a quantity and a unit price a line,
 * a credit typed as a negative price. The form used to hold cost as one box of free text, and
 * "Send for signature" folded it into a single lump line on the draft. With lines the breakdown
 * the office typed is the breakdown the customer signs: each priced line becomes its own line on
 * the Estimates draft, and the net change is their sum, worked out and never typed.
 *
 * Pure: the form keeps what was typed as strings, and this file reads them.
 */

export type ChangeOrderCostLine = {
  /** Stable within one form, for React keys and edits. */
  id: string
  item: string
  /** As typed; blank reads as 1. */
  quantity: string
  /** Dollars as typed; a leading minus is a credit. Blank means the line has no price yet. */
  unitPrice: string
}

export type PricedCostLine = {
  item: string
  quantity: number
  unitPriceCents: number
  amountCents: number
}

/** Keep digits and one decimal point while a quantity is typed. */
export function sanitizeQuantityTyping(raw: string): string {
  let out = ''
  let dotSeen = false
  for (const c of raw) {
    if (c >= '0' && c <= '9') out += c
    else if (c === '.' && !dotSeen) {
      dotSeen = true
      out += '.'
    }
  }
  return out
}

/** Keep digits, one decimal point and a leading minus while a unit price is typed. */
export function sanitizeUnitPriceTyping(raw: string): string {
  const cleaned = raw.replace(/,/g, '').replace(/−/g, '-').replace(/\$/g, '')
  let out = ''
  let dotSeen = false
  for (const c of cleaned) {
    if (c >= '0' && c <= '9') out += c
    else if (c === '.' && !dotSeen) {
      dotSeen = true
      out += '.'
    } else if (c === '-' && out === '') out = '-'
  }
  return out
}

/** A typed quantity as a number: blank is 1, and anything that is not a number above zero is null. */
export function costLineQuantity(raw: string): number | null {
  const t = sanitizeQuantityTyping(raw)
  if (t === '') return 1
  const n = Number(t)
  if (!Number.isFinite(n) || n <= 0) return null
  return n
}

/** A typed unit price in cents: blank is null (no price yet), a minus is a credit. */
export function costLineUnitPriceCents(raw: string): number | null {
  const t = sanitizeUnitPriceTyping(raw)
  if (t === '' || t === '-' || t === '.' || t === '-.') return null
  const n = Number(t)
  if (!Number.isFinite(n)) return null
  return Math.round(n * 100)
}

/** Quantity times unit price, in cents, or null while either cannot be read. */
export function costLineAmountCents(line: Pick<ChangeOrderCostLine, 'quantity' | 'unitPrice'>): number | null {
  const quantity = costLineQuantity(line.quantity)
  const unit = costLineUnitPriceCents(line.unitPrice)
  if (quantity === null || unit === null) return null
  return Math.round(quantity * unit)
}

/** Nothing typed on the line at all. */
export function isBlankCostLine(line: ChangeOrderCostLine): boolean {
  return line.item.trim() === '' && line.quantity.trim() === '' && line.unitPrice.trim() === ''
}

/** The lines that carry a readable amount, in the order typed. */
export function pricedCostLines(lines: ReadonlyArray<ChangeOrderCostLine>): PricedCostLine[] {
  const out: PricedCostLine[] = []
  for (const line of lines) {
    const quantity = costLineQuantity(line.quantity)
    const unitPriceCents = costLineUnitPriceCents(line.unitPrice)
    if (quantity === null || unitPriceCents === null) continue
    out.push({ item: line.item.trim(), quantity, unitPriceCents, amountCents: Math.round(quantity * unitPriceCents) })
  }
  return out
}

/** Signed sum of the priced lines: credits subtract. */
export function costLinesNetCents(lines: ReadonlyArray<ChangeOrderCostLine>): number {
  return pricedCostLines(lines).reduce((sum, l) => sum + l.amountCents, 0)
}

/** Lines with something typed that still have no readable amount: named so the form can say so. */
export function unfinishedCostLines(lines: ReadonlyArray<ChangeOrderCostLine>): ChangeOrderCostLine[] {
  return lines.filter((l) => !isBlankCostLine(l) && costLineAmountCents(l) === null)
}

/**
 * Lines that name an item and carry no price yet: work both sides know is coming and nobody can
 * price today. They stay out of the net, and the document lists them under their own heading so
 * the customer does not sign thinking the figure is the whole of it.
 */
export function toBePricedCostLines(lines: ReadonlyArray<ChangeOrderCostLine>): ChangeOrderCostLine[] {
  return lines.filter((l) => l.item.trim() !== '' && costLineUnitPriceCents(l.unitPrice) === null)
}

/** A not-yet-priced line as its words: the item, with its quantity in front when one above 1 was typed. */
export function toBePricedItemWords(line: Pick<ChangeOrderCostLine, 'item' | 'quantity'>): string {
  const quantity = costLineQuantity(line.quantity)
  const item = line.item.trim()
  return quantity !== null && quantity !== 1 ? `${formatCostLineQuantity(quantity)} × ${item}` : item
}

export const NOT_YET_PRICED_HEADING = 'Not yet priced'
export const NOT_YET_PRICED_SENTENCE = 'These items are not in the amount above. Each is priced in writing before that work starts.'

/** The not-yet-priced items as plain text under their heading, or '' when every named line has a price. */
export function notYetPricedText(lines: ReadonlyArray<ChangeOrderCostLine>): string {
  const open = toBePricedCostLines(lines)
  if (open.length === 0) return ''
  return [NOT_YET_PRICED_HEADING, ...open.map((l) => `- ${toBePricedItemWords(l)}`), NOT_YET_PRICED_SENTENCE].join('\n')
}

/** A fresh blank line whose id no line in the form holds. */
export function newCostLine(existing: ReadonlyArray<ChangeOrderCostLine>): ChangeOrderCostLine {
  const highest = existing.reduce((max, l) => {
    const n = Number(l.id)
    return Number.isInteger(n) && n > max ? n : max
  }, 0)
  return { id: String(highest + 1), item: '', quantity: '', unitPrice: '' }
}

/** A quantity as a person writes it: 2, 1.5, never 2.00. */
export function formatCostLineQuantity(quantity: number): string {
  return String(Math.round(quantity * 1000) / 1000)
}

/** The priced lines as the Estimates draft stores its lines. */
export function costLinesToEstimateLines(
  lines: ReadonlyArray<ChangeOrderCostLine>,
): Array<{ line_item: string; description: string; quantity: number; unit_price_cents: number; amount_cents: number }> {
  return pricedCostLines(lines).map((l, i) => ({
    line_item: l.item || `Line ${i + 1}`,
    description: '',
    quantity: l.quantity,
    unit_price_cents: l.unitPriceCents,
    amount_cents: l.amountCents,
  }))
}
