import { supabase } from '../supabase'
import { withSupabaseRetry } from '../../utils/errorHandling'
import type { PriorChangeOrderRow } from './changeOrderContract'

/** The change orders already written on a bid: their status and total, for the contract summary and the next number. */
export async function loadPriorChangeOrders(bidId: string): Promise<PriorChangeOrderRow[]> {
  const rows = await withSupabaseRetry(
    () => supabase.from('estimates').select('status, total_cents').eq('bid_id', bidId).eq('doc_kind', 'change_order'),
    'load the change orders already on this bid',
  )
  return (rows ?? []) as PriorChangeOrderRow[]
}
