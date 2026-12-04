/**
 * Builders in the header's search (punch list #465): the read. Every name the five cities' permits hold, asked once a
 * session through the Builders read itself (`research_builders_v2`), with the search's few columns only. The function
 * runs as the reader, so their own row policies decide what comes back. No logic here: the rules are `builderSearch.ts`.
 */
import { supabase } from '../supabase'
import { fetchAllRows } from '../supabasePaging'
import type { SupabaseClientResult } from '../../utils/errorHandling'
import { RESEARCH_CITIES } from './permitResearch'
import type { BuilderRow } from './permitBuilders'
import { BUILDER_SEARCH_COLUMNS, builderSearchRows, type BuilderSearchRow } from './builderSearch'

type Asked = Pick<BuilderRow, 'key' | 'name' | 'sample_contact' | 'permits' | 'cities'>
type Paged = PromiseLike<SupabaseClientResult<Asked[]>> & { select(columns: string): Paged; range(from: number, to: number): Paged }

let held: { reader: string; rows: Promise<BuilderSearchRow[]> } | null = null

async function read(): Promise<BuilderSearchRow[]> {
  const rows = await fetchAllRows<Asked>(
    (from, to) => (supabase.rpc('research_builders_v2' as never, { p_cities: [...RESEARCH_CITIES] } as never) as unknown as Paged).select(BUILDER_SEARCH_COLUMNS).range(from, to),
    'read the builders for the search',
  )
  return builderSearchRows(rows)
}

/**
 * Every builder the reader can see, for the header's search. Read once a session for a reader: the first ask reads,
 * and every later one is handed the same answer. Another reader on the same page reads afresh. An empty list when the
 * read fails, and a failed read is not kept, so the next time the box opens it asks again. The search box must never
 * break on this.
 */
export function loadBuildersForSearch(readerId: string): Promise<BuilderSearchRow[]> {
  if (held && held.reader === readerId) return held.rows
  const mine: Promise<BuilderSearchRow[]> = read().catch(() => {
    if (held && held.rows === mine) held = null
    return []
  })
  held = { reader: readerId, rows: mine }
  return mine
}

/** Forget the session's answer, for a test. */
export function forgetBuildersForSearch(): void {
  held = null
}
