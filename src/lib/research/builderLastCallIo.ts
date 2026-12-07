/**
 * Permits, a company's profile: the read behind *Never called* (punch list #465, step 3's leftover). Three
 * small reads, once when the page opens and again after a call is saved on it. No kernel logic here: the
 * words are `builderLastCall.ts`.
 */
import { escapeLike } from '../../utils/unifiedJobBidSearch'
import { withSupabaseRetry } from '../../utils/errorHandling'
import { CALL_INTERACTION_TYPES } from '../prospects/callingOrder'
import { supabase } from '../supabase'
import type { BuilderCalls, BuilderLastCall } from './builderLastCall'

/** The most leads of one name the read follows. A company has one or two. */
export const LEADS_READ_MAX = 50
/** The most calls counted. Past it the count would read short, and no lead holds that many. */
export const CALLS_READ_MAX = 1000

/**
 * The calls logged on every lead of this name, and of each name a person folded into it. Null when the reader may not read leads, which the page takes
 * as no line at all: to such a reader the database answers no rows, and that would read as *Never called*.
 */
export async function loadBuilderCalls(name: string, alsoNames: readonly string[] = []): Promise<BuilderCalls | null> {
  // The company's own name, then the names a person folded into it (punch list #465, step 6), each once, any case.
  const names: string[] = []
  for (const n of [name, ...alsoNames]) {
    const one = n.trim()
    if (one !== '' && !names.some((x) => x.toLowerCase() === one.toLowerCase())) names.push(one)
  }
  if (names.length === 0) return { leads: 0, calls: 0, last: null }
  // The leads' own gate, asked of the database: the office, and an estimator given the calling deck.
  const mayRead = await withSupabaseRetry(async () => await supabase.rpc('user_has_prospects_staff_access'), 'check who may read the leads')
  if (mayRead !== true) return null
  // The match the page's own call uses to find its lead (`builderCallIo.ts`), on either deck and whatever became of the lead.
  // One read a name: a name can hold a comma or a bracket, which a single either-or filter would read as its own marks.
  const lists = await Promise.all(names.map((company) => withSupabaseRetry(async () => await supabase.from('prospects').select('id').ilike('company_name', escapeLike(company)).limit(LEADS_READ_MAX), 'read their leads')))
  const ids = [...new Set(lists.flatMap((leads) => (leads ?? []).map((l) => l.id)))]
  if (ids.length === 0) return { leads: 0, calls: 0, last: null }
  const calls = await withSupabaseRetry(
    async () =>
      await supabase
        .from('prospect_comments')
        .select('interaction_type, created_at, created_by')
        .in('prospect_id', ids)
        .in('interaction_type', [...CALL_INTERACTION_TYPES])
        .order('created_at', { ascending: false })
        .limit(CALLS_READ_MAX),
    'read their calls',
  )
  const rows: BuilderLastCall[] = (calls ?? []).map((c) => ({ interaction_type: c.interaction_type, created_at: c.created_at, created_by: c.created_by }))
  return { leads: ids.length, calls: rows.length, last: rows[0] ?? null }
}
