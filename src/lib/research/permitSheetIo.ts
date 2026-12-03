/**
 * Permits, the sheet a person can change (punch list #464, step 2): the reads and the one write.
 * `permit_sheet_changes` is newer than the generated types, so the calls use the house `as never`
 * pattern until the next chore(types) regen. The table is append-only: a kept number is one insert
 * and an undo is one more. A moved kind of work is two rows in one insert.
 */
import { supabase } from '../supabase'
import { fetchAllRows } from '../supabasePaging'
import { formatErrorMessage, type SupabaseClientResult } from '../../utils/errorHandling'
import { resolveOfficeAnchor } from '../officeAddressSettings'
import { DEFAULT_VALUE_FLOOR, RESEARCH_CITIES, contactKeys, type ContactHistory } from './permitResearch'
import { loadContactHistory, loadWaitingPermits } from './permitResearchIo'
import { skimBuilderContext } from './permitBuilders'
import { scoresMiles } from './permitCityDoors'
import { skimDeck } from './permitSkim'
import type { SheetChangeInsert, SheetChangeRow, SheetDeck } from './permitSheet'

const COLUMNS = 'id, key, value, previous, undoes, changed_by, changed_at'

/** PostgREST's "table not found": the window after the client deploys and before the table's migration is pushed. */
function missingTable(error: { message?: string; code?: string } | null): boolean {
  return error != null && (error.code === 'PGRST205' || error.code === '42P01' || /could not find the table|does not exist/i.test(error.message ?? ''))
}

/**
 * Every change kept on the sheet, newest first. The fold needs the newest row of every key, so the
 * read takes every row and not the first page. A table that is not there yet reads as no change,
 * which is today's rules.
 */
export async function loadSheetChanges(): Promise<SheetChangeRow[]> {
  const doing = 'read the sheet of what we want'
  type Ordered = PromiseLike<SupabaseClientResult<SheetChangeRow[]>> & { order(column: string, options: { ascending: boolean }): Ordered; range(from: number, to: number): Ordered }
  try {
    return await fetchAllRows<SheetChangeRow>(
      (from, to) => (supabase.from('permit_sheet_changes' as never).select(COLUMNS) as unknown as Ordered).order('changed_at', { ascending: false }).order('id', { ascending: false }).range(from, to),
      doing,
    )
  } catch (e) {
    if (missingTable(e as { message?: string; code?: string })) return []
    throw new Error(`Could not ${doing}: ${formatErrorMessage(e)}`)
  }
}

/** Keep one change, in the caller's own name. The database stamps who and when. Answers the row as kept. */
export async function keepSheetChange(change: SheetChangeInsert): Promise<SheetChangeRow> {
  type One = { select(columns: string): { single(): PromiseLike<SupabaseClientResult<SheetChangeRow>> } }
  const { data, error } = await (supabase.from('permit_sheet_changes' as never).insert(change as never) as unknown as One).select(COLUMNS).single()
  if (error || !data) throw new Error(`Could not keep the change: ${formatErrorMessage(error)}`)
  return data
}

/**
 * Keep several changes as one write: a kind of work moved from one band to another changes two lists,
 * and both land or neither does. Answers the rows as kept, in the order given.
 */
export async function keepSheetChanges(changes: readonly SheetChangeInsert[]): Promise<SheetChangeRow[]> {
  if (changes.length === 0) return []
  type Many = { select(columns: string): PromiseLike<SupabaseClientResult<SheetChangeRow[]>> }
  const { data, error } = await (supabase.from('permit_sheet_changes' as never).insert(changes as never) as unknown as Many).select(COLUMNS)
  if (error || !data) throw new Error(`Could not keep the change: ${formatErrorMessage(error)}`)
  return changes.map((c, i) => data.find((r) => r.key === c.key) ?? data[i]!)
}

/**
 * Every city's deck as the skim deals it, each with the context it was scored in: the permits that
 * wait, read against our history with the names on them. What a changed sheet would move is counted
 * over these. Null before the permits' read is on the database.
 */
export async function loadSkimDecks(todayYmd: string): Promise<SheetDeck[] | null> {
  const office = await resolveOfficeAnchor().catch(() => null)
  const decks: SheetDeck[] = []
  for (const city of RESEARCH_CITIES) {
    const rows = await loadWaitingPermits(city, DEFAULT_VALUE_FLOOR)
    if (!rows) return null
    if (rows.length === 0) continue
    // Our history with the names in the deck, as the deck reads it. Without it the deck still stands.
    const keys = [...new Set(rows.flatMap((r) => contactKeys(r.contact)))].sort()
    const history: Map<string, ContactHistory> = keys.length > 0 ? await loadContactHistory(keys).catch(() => new Map<string, ContactHistory>()) : new Map<string, ContactHistory>()
    const ctx = { todayYmd, office, history, scoreMiles: scoresMiles(city, office), ...skimBuilderContext(rows) }
    decks.push({ cards: skimDeck(rows, ctx, DEFAULT_VALUE_FLOOR), ctx })
  }
  return decks
}
