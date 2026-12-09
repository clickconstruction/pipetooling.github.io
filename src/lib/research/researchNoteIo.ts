/**
 * Permits, the research note (punch list #464, step 4): the browser's two reads. `permit-research` writes
 * `permit_research_notes` and `permit_research_runs` each morning as the service role, and the people who
 * research read them. Nothing here writes. Both tables are newer than the generated types, so the calls
 * use the house `as never` pattern until the next chore(types) regen.
 */
import { supabase } from '../supabase'
import { formatErrorMessage, type SupabaseClientResult } from '../../utils/errorHandling'
import type { NoteRow, RunRow } from './researchNote'

const NOTE_COLUMNS = 'permit_id, builder_key, band, facts, could_not_find, line, read_at'
const RUN_COLUMNS = 'ran_at, want, want_read, acceptable, acceptable_read, not_fit, ms, error, lots_asked, lots_found, lots_waiting'

/** How many permits one request asks for. A permit's id is 36 letters, so a hundred keep the address short. */
export const NOTE_ID_CHUNK = 100

/** PostgREST's "table not found": the window after the client deploys and before the tables' migration is pushed. */
function missingTable(error: { message?: string | null; code?: string | null } | null): boolean {
  return error != null && (error.code === 'PGRST205' || error.code === '42P01' || /could not find the table|does not exist/i.test(error.message ?? ''))
}

/**
 * The notes a robot wrote for these permits. A permit nobody read has no row. The ids are asked a hundred
 * at a time, side by side. A table that is not there yet reads as no note.
 */
export async function loadResearchNotes(permitIds: readonly string[]): Promise<NoteRow[]> {
  const ids = [...new Set(permitIds.filter((id) => id !== ''))]
  if (ids.length === 0) return []
  const parts: string[][] = []
  for (let i = 0; i < ids.length; i += NOTE_ID_CHUNK) parts.push(ids.slice(i, i + NOTE_ID_CHUNK))
  type In = { in(column: string, values: readonly string[]): PromiseLike<SupabaseClientResult<NoteRow[]>> }
  const answers = await Promise.all(parts.map((part) => (supabase.from('permit_research_notes' as never).select(NOTE_COLUMNS) as unknown as In).in('permit_id', part)))
  const out: NoteRow[] = []
  for (const { data, error } of answers) {
    if (error) {
      if (missingTable(error)) return []
      throw new Error(`Could not read the robot's notes: ${formatErrorMessage(error)}`)
    }
    out.push(...(data ?? []))
  }
  return out
}

/** The newest run's row: how many each band held and how many were read. Null before the first run. */
export async function loadLatestResearchRun(): Promise<RunRow | null> {
  type Newest = { order(column: string, options: { ascending: boolean }): { limit(n: number): PromiseLike<SupabaseClientResult<RunRow[]>> } }
  const { data, error } = await (supabase.from('permit_research_runs' as never).select(RUN_COLUMNS) as unknown as Newest).order('ran_at', { ascending: false }).limit(1)
  if (error) {
    if (missingTable(error)) return null
    throw new Error(`Could not read the robot's last run: ${formatErrorMessage(error)}`)
  }
  return data?.[0] ?? null
}
