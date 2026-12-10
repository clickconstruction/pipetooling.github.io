/**
 * The office's own low mark on a part: its reads and its one write (punch list #503, call 2). The rules are
 * `lowMark.ts`. The column is `material_parts.low_mark`, and `part_low_marks()` hands the marks to every seat.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../supabase'
import { formatErrorMessage, withSupabaseRetry } from '../../utils/errorHandling'
import { lowMarkOf, type PartLowMark } from './lowMark'

// The column and the function are ahead of the generated types until they regenerate after the push.
const db = supabase as unknown as SupabaseClient

/** One part's mark, or why it could not be read. */
export async function readLowMark(partId: string): Promise<{ mark: number | null; error: string | null }> {
  try {
    const row = await withSupabaseRetry<{ low_mark: unknown } | null>(() => db.from('material_parts').select('low_mark').eq('id', partId).maybeSingle(), 'read the part’s low mark')
    return { mark: lowMarkOf(row?.low_mark), error: null }
  } catch (e) {
    return { mark: null, error: formatErrorMessage(e, 'The low mark could not be read.') }
  }
}

/**
 * Every part that carries a mark, through `part_low_marks()`: the one door that hands the marks to every signed-in
 * seat. A helper and a subcontractor read no row of the parts book, and theirs is the screen at the box. It answers
 * part id and mark pairs and nothing else. Marks are rare, since none is ever asked for, so this is one short read
 * however long the parts book is. Hand the rows to `marksByKey`.
 */
export async function readLowMarks(): Promise<{ parts: PartLowMark[]; error: string | null }> {
  try {
    const rows = await withSupabaseRetry<Array<{ part_id: string; low_mark: unknown }> | null>(() => db.rpc('part_low_marks'), 'read the low marks')
    return { parts: (rows ?? []).map((r) => ({ id: r.part_id, low_mark: r.low_mark })), error: null }
  } catch (e) {
    return { parts: [], error: formatErrorMessage(e, 'The low marks could not be read.') }
  }
}

/** Keeps a part's mark, or clears it with none. Answers why when the database refused. */
export async function saveLowMark(partId: string, mark: number | null): Promise<string | null> {
  try {
    await withSupabaseRetry<null>(() => db.from('material_parts').update({ low_mark: mark }).eq('id', partId), 'keep the part’s low mark')
    return null
  } catch (e) {
    return formatErrorMessage(e, 'The low mark was not kept.')
  }
}
