import type { Tables } from '../../types/database'
import type { DeliveryLoad } from './deliveriesByDay'
import type { ArrivalRowLite } from './deliveryArrival'
import type { OrderLineLite } from './deliveryLoads'

export type OrderReceipt = ArrivalRowLite & Partial<Pick<Tables<'delivery_arrivals'>, 'job_id' | 'landed_at' | 'landed_order_id' | 'pending_inventory'>>

/** Grouping stays with orderLoads. One pick wins over typed numbers, but a supplier number
 * alone proves neither a unique Materials match nor the viewer's access to such an order. */
export function withOrderLabels(loads: DeliveryLoad[], lines: OrderLineLite[], names: ReadonlyMap<string, string> | null): DeliveryLoad[] {
  const byLine = new Map(lines.map(line => [line.id, line]))
  return loads.map(load => {
    if (load.source !== 'order') return load
    const rows = load.lineIds.map(id => byLine.get(id))
    const picks = new Set(rows.flatMap(row => row?.purchase_order_id ? [row.purchase_order_id] : []))
    const ref = rows[0]?.po_ref?.trim()
    const supplier = ref ? 'Supplier ref ' + ref : ''
    const info = (label: string, conflict = false, visibleId?: string) => ({
      ...load, orderInfo: { label: (conflict ? [supplier, label] : [label, supplier]).filter(Boolean).join(' · '), conflict, visibleId },
    })
    if (picks.size > 1) return info('Different orders linked. Check Procure.', true)
    const [id] = picks
    if (!id) return info(ref ? '' : 'No linked order or supplier number')
    if (!names) return info('Could not read the linked order')
    if (!names.has(id)) return info('Linked order unavailable')
    return info('Linked order · ' + (names.get(id) || 'No name'), false, id)
  })
}

/** A purchase order posts once per job. A different load can share the order, or multiple
 * receipt groups can now share a row. Never infer a posting from a date or a partial overlap. */
export function withInventoryNotes(loads: DeliveryLoad[], receipts: OrderReceipt[]): DeliveryLoad[] {
  const posted = new Set<string>()
  const byLine = new Map<string, OrderReceipt[]>()
  for (const receipt of receipts) {
    if (!receipt.job_id || receipt.source !== 'order' || receipt.answer !== 'all') continue
    if (receipt.landed_at && receipt.landed_order_id) posted.add(receipt.job_id + '/' + receipt.landed_order_id)
    for (const id of receipt.line_ids) {
      const list = byLine.get(id) ?? []
      list.push(receipt)
      byLine.set(id, list)
    }
  }
  return loads.map(load => {
    if (!load.orderInfo) return load
    const pick = load.orderInfo.visibleId
    const atJob = pick && load.jobId && posted.has(load.jobId + '/' + pick)
    const note = (inventoryNote: string) => ({ ...load, inventoryNote })
    if (!load.arrival) return atJob ? note('This order already posted to this job.') : load
    const ids = new Set(load.lineIds)
    const same = (byLine.get(load.lineIds[0] ?? '') ?? []).filter(r =>
      r.job_id === load.jobId && r.arrived_on === load.arrival?.on && r.line_ids.length === ids.size && r.line_ids.every(id => ids.has(id)))
    const receipt = same.length === 1 ? same[0] : undefined
    if (receipt?.landed_at) {
      if (pick && receipt.landed_order_id && receipt.landed_order_id !== pick) return note('This receipt posted a different order. Check Procure.')
      return note('This receipt posted the whole order to Unsorted.')
    }
    if (atJob) return note('This order already posted to this job.')
    if (receipt?.pending_inventory) return note('Inventory update pending for this receipt.')
    return note('Inventory unconfirmed. Check with the office.')
  })
}
