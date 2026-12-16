import { supabase } from '../supabase'
import { withSupabaseRetry } from '../../utils/errorHandling'
import type { OrderIncrement } from '../materials/orderIncrement'
import type { PipeGroup, PipePart } from './pricingRoundUp'

export type PipeScope = { bidId: string; versionId: string | null; rowId: string }

// Read only when a row opens. First find the actual catalog IDs on this row,
// then collect those IDs across the version, including lines with no rule.
export async function loadPipeGroups({ bidId, versionId, rowId }: PipeScope): Promise<PipeGroup[]> {
  const links = await withSupabaseRetry(() => {
    const q = supabase.from('bids_takeoff_rough_part_lines')
      .select('part_id, material_parts(id, name, order_increment, order_increment_unit, part_types(order_increment, order_increment_unit))')
      .eq('bid_id', bidId).eq('count_row_id', rowId)
    return versionId ? q.eq('bid_version_id', versionId) : q.is('bid_version_id', null)
  }, 'Read pipe parts')
  const parts = new Map<string, PipePart>()
  for (const link of links ?? []) {
    if (!link.part_id) continue
    if (!link.material_parts) throw new Error('Check the linked part in Takeoffs before rounding.')
    parts.set(link.part_id, link.material_parts)
  }
  if (!parts.size) return []
  const lines = await withSupabaseRetry(async () => {
    const q = supabase.from('bids_takeoff_rough_part_lines')
      .select('id, part_id, count_row_id, quantity, unit_price, order_increment, order_increment_unit', { count: 'exact' })
      .eq('bid_id', bidId).in('part_id', Array.from(parts.keys()))
    const res = await (versionId ? q.eq('bid_version_id', versionId) : q.is('bid_version_id', null))
    if (!res.error && res.count !== res.data.length) throw new Error('The parts list is incomplete. Check the order in Takeoffs.')
    return res
  }, 'Read pipe footage')
  return Array.from(parts.values(), part => ({
    part, lines: (lines ?? []).filter(l => l.part_id === part.id).map(l => ({ ...l, part_id: part.id })),
  }))
}

export async function savePipeRule({ bidId, versionId }: PipeScope, group: PipeGroup, rule: OrderIncrement | null) {
  const result = await withSupabaseRetry(() => {
    const q = supabase.from('bids_takeoff_rough_part_lines')
      .update({ order_increment: rule?.increment ?? null, order_increment_unit: rule?.unit ?? null })
      .eq('bid_id', bidId).eq('part_id', group.part.id).in('id', group.lines.map(l => l.id))
    return (versionId ? q.eq('bid_version_id', versionId) : q.is('bid_version_id', null)).select('id')
  }, 'Save Sold in for this bid version')
  if (result?.length !== group.lines.length) throw new Error('Some lines were not saved. Reopen Round up to check the part.')
}
