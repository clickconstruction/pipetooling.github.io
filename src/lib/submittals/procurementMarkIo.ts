import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '../../types/database'
import { formatErrorMessage } from '../../utils/errorHandling'
import type { ProcurementRow } from './procurementLog'
import { loadProcurementItems, procurementRecordFromRow, type ProcurementItemRow } from './procurementLogIo'

type Client = SupabaseClient<Database>
export type ProcurementMark = { ordered_on: string; po_ref?: string } | { delivered_on: string }
export type HeldMark = { row: ProcurementRow; name: string; reason: string }

function matches(record: ProcurementItemRow, patch: ProcurementMark): boolean {
  return 'delivered_on' in patch ? record.delivered_on === patch.delivered_on
    : record.ordered_on === patch.ordered_on && (!patch.po_ref || record.po_ref === patch.po_ref)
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

/** A bulk action owns its feedback. Never let a per-line toast stand in for a save receipt. */
export async function markProcurementLines(client: Client, bidId: string, rows: ProcurementRow[], patch: ProcurementMark) {
  // A retry may follow a committed insert whose reply AND first read-back were lost.
  // Read once per batch, before any write, and never turn a failed read into an empty log.
  const fresh = await loadProcurementItems(client, bidId)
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
  return { records: Array.from(records.values(), procurementRecordFromRow), failed }
}
