import { supabase } from '../supabase'
import { withSupabaseRetry } from '../../utils/errorHandling'
import type { DeliveryLoad } from '../materials/deliveriesByDay'

/**
 * The reads behind the Needs you line of loads that need a call (punch list #502).
 *
 * The Deliveries tab's read is about twenty reads, too many to make on every open of the Dashboard for a line that
 * is empty most days. So `anyDue` asks first, with two reads of one row each: is there a delivery wait or an ordered
 * line whose day is today or past and that is not in? No is the common answer and it ends there. Yes brings the
 * tab's own read, lazily, so the card counts with the tab's rule and its rows.
 */
export interface LoadsToCallIo {
  anyDue: (today: string) => Promise<boolean>
  loads: (today: string) => Promise<DeliveryLoad[]>
}

const isDay = (s: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(s)

async function anyDue(today: string): Promise<boolean> {
  if (!isDay(today)) return false
  const [waits, lines] = await Promise.all([
    withSupabaseRetry(() => supabase.from('gc_schedule_waits').select('id').eq('kind', 'delivery').is('done_on', null).lte('expected_on', today).limit(1), 'look for a delivery due'),
    withSupabaseRetry(() => supabase.from('bid_procurement_items').select('id').not('ordered_on', 'is', null).is('delivered_on', null).lte('expected_on', today).limit(1), 'look for an ordered line due'),
  ])
  return (waits?.length ?? 0) + (lines?.length ?? 0) > 0
}

async function loads(today: string): Promise<DeliveryLoad[]> {
  const { supabaseDeliveryLoadsIo } = await import('../materials/deliveryLoadsIo')
  return supabaseDeliveryLoadsIo.read(today, false)
}

export const loadsToCallIo: LoadsToCallIo = { anyDue, loads }
