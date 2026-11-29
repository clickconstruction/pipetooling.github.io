import { supabase } from '../supabase'
import { fetchAllRows, fetchAllRowsChunkedIn } from '../supabasePaging'
import type { GcPicksUnreadCustomer, GcPicksUnreadPick, GcPicksUnreadSend } from './gcPicksUnread'

/**
 * The reads behind *a GC sent their picks* (punch list #404, step 10): the sends of picks nobody has read, then the
 * sends they answer for the builder and the GC, then the GCs' names. The first read is small and usually empty, and
 * with none nothing else is read. The table's policy hands a dev its rows and everyone else none.
 */
export type GcPicksUnreadSources = { picks: GcPicksUnreadPick[]; sends: GcPicksUnreadSend[]; customers: GcPicksUnreadCustomer[] }
export type GcPicksUnreadIo = { fetchSources: () => Promise<GcPicksUnreadSources> }

async function fetchSources(): Promise<GcPicksUnreadSources> {
  const picks = await fetchAllRows<GcPicksUnreadPick>(
    (from, to) => supabase.from('document_builder_picks').select('id, send_id, sent_at').is('read_at', null).order('sent_at').order('id').range(from, to),
    'a GC’s picks: the ones to read',
  )
  if (picks.length === 0) return { picks: [], sends: [], customers: [] }
  const sendIds = [...new Set(picks.map((p) => p.send_id))]
  const sends = await fetchAllRowsChunkedIn<GcPicksUnreadSend, string>(
    sendIds,
    (chunk, from, to) => supabase.from('document_builder_sends').select('id, builder_key, customer_id').in('id', chunk).order('id').range(from, to),
    'a GC’s picks: the sends',
  )
  const customerIds = [...new Set(sends.map((s) => s.customer_id).filter((id): id is string => !!id))]
  const customers = customerIds.length
    ? await fetchAllRowsChunkedIn<GcPicksUnreadCustomer, string>(customerIds, (chunk, from, to) => supabase.from('customers').select('id, name').in('id', chunk).order('id').range(from, to), 'a GC’s picks: the GCs')
    : []
  return { picks, sends, customers }
}

export const gcPicksUnreadIo: GcPicksUnreadIo = { fetchSources }
