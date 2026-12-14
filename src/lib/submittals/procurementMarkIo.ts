import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '../../types/database'
import { formatErrorMessage } from '../../utils/errorHandling'
import type { ProcurementRow } from './procurementLog'
import { loadProcurementItems, procurementRecordFromRow, type ProcurementItemRow } from './procurementLogIo'

type Client = SupabaseClient<Database>
export type ProcurementMark = { ordered_on: string; po_ref?: string; purchase_order_id?: string } | { delivered_on: string }
export type HeldMark = { row: ProcurementRow; name: string; reason: string }

function matches(record: ProcurementItemRow, patch: ProcurementMark): boolean {
  return 'delivered_on' in patch ? record.delivered_on === patch.delivered_on
    : record.ordered_on === patch.ordered_on && (!patch.po_ref || record.po_ref === patch.po_ref)
      && (!patch.purchase_order_id || record.purchase_order_id === patch.purchase_order_id)
}

// Use the table's two unique keys for a new line. A tag by itself must not find a part of that tag.
// Hand-entered rows have neither key and are only ever updated by id.
async function confirmLine(client: Client, bidId: string, row: ProcurementRow, id: string | undefined) {
  const q = client.from('bid_procurement_items').select('*').eq('bid_id', bidId)
  const read = id ? q.eq('id', id) : row.partKey ? q.eq('part_key', row.partKey) : q.eq('tag', row.tag!).is('part_key', null)
  const { data, error } = await read
  if (error) throw error
  return data?.length === 1 ? data[0] : undefined
}

// Delivery groups by reference and expected day within a bid. Two different picks on one
// load prevent the field crew's arrival from landing any parts. Check unticked lines as well.
function loadKey(ref: string, expected: string | null) {
  const normalized = ref.trim().toLowerCase()
  return normalized ? (expected ?? '') + ':' + normalized : null
}

function linkedLoads(items: ProcurementItemRow[]) {
  const loads = new Map<string, Set<string>>()
  for (const item of items) {
    const key = loadKey(item.po_ref ?? '', item.expected_on)
    if (key && item.ordered_on && !item.delivered_on && item.purchase_order_id) {
      const ids = loads.get(key) ?? new Set<string>()
      ids.add(item.purchase_order_id)
      loads.set(key, ids)
    }
  }
  return loads
}

/** A bulk action owns its feedback. Never let a per-line toast stand in for a save receipt. */
export async function markProcurementLines(client: Client, bidId: string, rows: ProcurementRow[], patch: ProcurementMark) {
  // A retry may follow a committed insert whose reply AND first read-back were lost.
  // Read once per batch, before any write, and never turn a failed read into an empty log.
  const pick = 'ordered_on' in patch ? patch.purchase_order_id : undefined
  if (pick) {
    // Check visibility again on every retry. The menu may predate a deletion or access change.
    const { data, error } = await client.from('purchase_orders').select('id').eq('id', pick)
    if (error) throw error
    if (data?.length !== 1 || data[0]?.id !== pick) throw new Error('This purchase order is no longer available. Choose another order.')
  }
  const fresh = await loadProcurementItems(client, bidId)
  const loads = linkedLoads(fresh)
  const records = new Map(fresh.map(r => [r.id, r]))
  const byKey = new Map(fresh.map(r => [r.part_key ? 'part:' + r.part_key : r.tag ?? 'hand:' + r.id, r]))
  let next = fresh.reduce((max, r) => Math.max(max, r.sort_order), -1)
  const failed: HeldMark[] = []
  for (const row of rows) {
    const old = row.recordId ? records.get(row.recordId) : byKey.get(row.key)
    const hold = (reason: string) => failed.push({ row, name: [row.tag, row.product].filter(Boolean).join(' · '), reason })
    if (!old && (row.recordId || (!row.partKey && !row.tag))) {
      hold('This line is no longer available. Refresh the log.')
      continue
    }
    if (pick && old?.purchase_order_id && old.purchase_order_id !== pick) {
      hold('A different purchase order is already linked. Check this line under Dates.')
      continue
    }
    if ('ordered_on' in patch && !old?.delivered_on) {
      const key = loadKey(patch.po_ref ?? old?.po_ref ?? '', old?.expected_on ?? null)
      const linked = pick ?? old?.purchase_order_id
      if (key && linked && [...(loads.get(key) ?? [])].some(id => id !== linked)) {
        hold('Another line on this load links to a different purchase order. Check the PO and expected date.')
        continue
      }
      if (key && linked) loads.set(key, new Set([linked]))
    }
    if (old && matches(old, patch)) continue
    if (old && (!row.recordId || ('delivered_on' in patch
      ? (old.delivered_on ?? null) !== row.deliveredOn
      : (old.ordered_on ?? null) !== row.orderedOn || old.po_ref !== row.poRef))) {
      hold('This line changed. Check its dates before trying again.')
      continue
    }
    try {
      const table = client.from('bid_procurement_items')
      // Compare the previous values on the write itself. A concurrent edit returns zero rows.
      const update = (current: ProcurementItemRow) => {
        const q = table.update(patch).eq('bid_id', bidId).eq('id', current.id)
        if ('delivered_on' in patch) return current.delivered_on ? q.eq('delivered_on', current.delivered_on) : q.is('delivered_on', null)
        q.eq('po_ref', current.po_ref)
        if (current.purchase_order_id) q.eq('purchase_order_id', current.purchase_order_id)
        else q.is('purchase_order_id', null)
        if (current.expected_on) q.eq('expected_on', current.expected_on)
        else q.is('expected_on', null)
        return current.ordered_on ? q.eq('ordered_on', current.ordered_on) : q.is('ordered_on', null)
      }
      const write = old ? update(old)
        : table.insert({ bid_id: bidId, tag: row.tag, ...(row.partKey ? { part_key: row.partKey } : {}), sort_order: ++next, ...patch })
      const { data, error } = await write.select('*')
      if (error) throw error
      const saved = data?.length === 1 ? data[0] : undefined
      if (!saved?.id || saved.bid_id !== bidId || (old && saved.id !== old.id) || !matches(saved, patch)) {
        throw new Error('Could not confirm the save.')
      }
      records.set(saved.id, saved)
    } catch (error) {
      // A connection failure does not tell us whether the transaction committed.
      try {
        const seen = await confirmLine(client, bidId, row, old?.id)
        if (seen) {
          records.set(seen.id, seen)
          if (matches(seen, patch)) continue
        }
        hold(formatErrorMessage(error, 'Could not save this line.'))
      } catch {
        hold('Could not confirm this line. Retry to check it before saving.')
      }
    }
  }
  const picks: Record<string, string> = {}
  for (const r of records.values()) if (r.purchase_order_id) picks[r.id] = r.purchase_order_id
  return { records: Array.from(records.values(), procurementRecordFromRow), picks, failed }
}
