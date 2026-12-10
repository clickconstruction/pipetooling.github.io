import { supabase } from '../../supabase'
import type { WaitArrivals } from './waitTakeOff'

/**
 * What a delivery wait carries of its arrival, read at the Take it off press (finding 1097). The newest answer and
 * how many there are. Null when the read fails: the window then says what may go, and the press is not stopped.
 */
export async function readWaitArrivals(waitId: string): Promise<WaitArrivals> {
  try {
    const { data, error, count } = await supabase
      .from('delivery_arrivals')
      .select('answer, by_name', { count: 'exact' })
      .eq('wait_id', waitId)
      .order('arrived_at', { ascending: false })
      .limit(1)
    if (error) return null
    const row = data?.[0]
    const newest = row ? { answer: row.answer === 'short' ? ('short' as const) : ('all' as const), by: row.by_name ?? '' } : null
    return { count: count ?? (newest ? 1 : 0), newest }
  } catch {
    return null
  }
}
