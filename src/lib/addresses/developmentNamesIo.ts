/**
 * The names of a few developments, by id (punch list #439): what a paper's line needs to say *for the site Old Quarry
 * Ranch* when the paper names a development and not an address. Read under the table's own row security.
 */
import { supabase } from '../supabase'
import { withSupabaseRetry } from '../../utils/errorHandling'

/** The most ids one read asks for: a page of papers names a handful of developments. */
export const DEVELOPMENT_NAMES_MAX = 100

export async function readDevelopmentNames(ids: ReadonlyArray<string>): Promise<Map<string, string>> {
  const asked = [...new Set(ids.filter(Boolean))].slice(0, DEVELOPMENT_NAMES_MAX)
  if (asked.length === 0) return new Map()
  const rows = await withSupabaseRetry(async () => supabase.from('developments').select('id, name').in('id', asked), 'read the developments’ names')
  const out = new Map<string, string>()
  for (const r of (rows as Array<{ id: string; name: string | null }> | null) ?? []) {
    const name = (r.name ?? '').trim()
    if (name) out.set(r.id, name)
  }
  return out
}
