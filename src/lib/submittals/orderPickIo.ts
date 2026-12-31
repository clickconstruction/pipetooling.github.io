import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '../../types/database'
import { fetchAllRows } from '../supabasePaging'
import { PICK_LIMIT, picksToRead, type PickOrder } from './orderPick'

type Client = SupabaseClient<Database>

/**
 * The purchase order picked on each line of a bid's order log, by the line's record id (punch list #502, call
 * 502-U2). A line with no pick is left out. Read apart from the log's own read, so the log draws when this fails.
 */
export async function loadOrderPicks(supabase: Client, bidId: string): Promise<Record<string, string>> {
  const data = await fetchAllRows((from, to) => supabase.from('bid_procurement_items').select('id, purchase_order_id').eq('bid_id', bidId)
    .order('id').range(from, to), 'procurement_order_picks')
  const picks: Record<string, string> = {}
  for (const r of data ?? []) if (r.purchase_order_id) picks[r.id] = r.purchase_order_id
  return picks
}

const orderOf = (r: { id: string; name: string | null; status: string | null; created_at: string | null }): PickOrder => ({ id: r.id, name: r.name ?? '', status: r.status ?? '', createdAt: r.created_at ?? '' })

/**
 * The orders a pick offers: the ones the person may read (the table's own row policy decides), newest first, at most
 * `PICK_LIMIT`, and after them each picked order the list does not hold. A picked order the person cannot read comes
 * back in neither, and the control says so.
 */
export async function loadPickOrders(supabase: Client, picks: Readonly<Record<string, string>>): Promise<PickOrder[]> {
  const { data, error } = await supabase.from('purchase_orders').select('id, name, status, created_at').order('created_at', { ascending: false }).limit(PICK_LIMIT)
  if (error) throw error
  const orders = (data ?? []).map(orderOf)
  const older = picksToRead(orders, picks)
  if (older.length === 0) return orders
  const more = await supabase.from('purchase_orders').select('id, name, status, created_at').in('id', older)
  if (more.error) throw more.error
  return [...orders, ...(more.data ?? []).map(orderOf)]
}
