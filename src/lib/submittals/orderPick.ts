import type { ProcurementRecord, ProcurementRow } from './procurementLog'

/**
 * The purchase order picked on a line of the order log (punch list #502, call 502-U2). The office types a supply
 * house's own number in the line's number box, and that names no Materials purchase order. So the line also carries
 * the purchase order itself (`bid_procurement_items.purchase_order_id`), and when its load arrives whole the picked
 * order's parts land in the job's Unsorted place (`delivery_land_order`).
 *
 * The pick offers the orders the person may read, newest first, at most `PICK_LIMIT`. The picked one is always
 * shown, whether it is older than the list or one the person cannot open. Pure.
 */

/** How many orders the pick offers, newest first (call 502-U2d). */
export const PICK_LIMIT = 200

/** A Materials purchase order as the pick reads it. */
export interface PickOrder {
  id: string
  name: string
  /** `draft` or `finalized`. */
  status: string
  /** When it was made, an ISO time. */
  createdAt: string
}

export interface PickOption {
  /** The order's id. Empty for the option that picks none. */
  value: string
  label: string
}

/** The control's name on the line. */
export const PICK_LABEL = 'Purchase order'
/** The option that picks none. */
export const PICK_NONE = 'No order picked'
/** A picked order the person cannot open, or one that is no longer among the orders read. */
export const PICK_UNREAD = 'An order you cannot open'
/** What the pick is for, said under the pointer. */
export const PICK_TITLE = 'The Materials purchase order this line came on. When the whole load arrives, its parts land in Unsorted.'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** The day an order was made, as `Dec 11`. Empty for a time that is not one. */
function madeOn(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso)
  if (!m) return ''
  const month = MONTHS[Number(m[2]) - 1]
  return month ? `${month} ${Number(m[3])}` : ''
}

const clean = (name: string): string => name.replace(/\s+/g, ' ').trim()

/**
 * The options of one line's pick: none, then the orders newest first, at most `PICK_LIMIT`. An order names itself.
 * A draft says so, since a draft's parts land too. Two orders of one name each add the day they were made.
 * The picked order is added at the foot when the list does not hold it.
 */
export function pickOptions(orders: ReadonlyArray<PickOrder>, pickedId: string | null, known: ReadonlyArray<PickOrder> = []): PickOption[] {
  const newest = [...orders].sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : a.id < b.id ? -1 : 1)).slice(0, PICK_LIMIT)
  const shown = [...newest]
  if (pickedId && !shown.some((o) => o.id === pickedId)) {
    const older = orders.find((o) => o.id === pickedId) ?? known.find((o) => o.id === pickedId)
    if (older) shown.push(older)
  }
  const names = new Map<string, number>()
  for (const o of shown) {
    const key = clean(o.name).toLowerCase()
    names.set(key, (names.get(key) ?? 0) + 1)
  }
  const options: PickOption[] = [{ value: '', label: PICK_NONE }]
  for (const o of shown) {
    const name = clean(o.name) || 'An order with no name'
    const bits = [name]
    if ((names.get(clean(o.name).toLowerCase()) ?? 0) > 1) {
      const day = madeOn(o.createdAt)
      if (day) bits.push(`made ${day}`)
    }
    if (o.status === 'draft') bits.push('draft')
    options.push({ value: o.id, label: bits.join(' · ') })
  }
  if (pickedId && !shown.some((o) => o.id === pickedId)) options.push({ value: pickedId, label: PICK_UNREAD })
  return options
}

/** The picked orders the newest list does not hold, to be read by id. */
export function picksToRead(orders: ReadonlyArray<PickOrder>, picks: Readonly<Record<string, string>>): string[] {
  const have = new Set(orders.map((o) => o.id))
  return [...new Set(Object.values(picks))].filter((id) => id && !have.has(id)).sort()
}

/** Deliveries groups a bid's lines by typed supplier reference and stored expected day.
 * A blank number makes a separate load. A date estimated from lead time is not stored. */
export function orderLoadKey(ref: string, expected: string | null): string | null {
  const normalized = ref.trim().toLowerCase()
  return normalized ? (expected ?? '') + ':' + normalized : null
}

/** Preview the open loads sharing this Materials order, including unticked lines. */
export function pickSpansLoads(
  order: string, reference: string, chosen: readonly ProcurementRow[],
  records: readonly ProcurementRecord[], picks: Readonly<Record<string, string>>,
): boolean {
  const selected = new Set(chosen.map(row => row.recordId))
  const loads = new Set<string>()
  const typed = reference.trim()
  for (const row of chosen) {
    const existing = row.recordId && picks[row.recordId]
    if (row.deliveredOn || (existing && existing !== order)) continue
    const key = orderLoadKey(typed || row.poRef, row.expectedSource === 'house' ? row.expectedOn : null)
    loads.add(key ?? 'line:' + row.key)
  }
  for (const line of records) {
    if (!line.id || selected.has(line.id) || !line.orderedOn || line.deliveredOn || picks[line.id] !== order) continue
    loads.add(orderLoadKey(line.poRef, line.expectedOn) ?? 'record:' + line.id)
  }
  return loads.size > 1
}
