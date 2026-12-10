/**
 * The office's own low mark on a part: its reads and its one write (punch list #503, call 2). The rules are
 * `lowMark.ts`. The column is `material_parts.low_mark`.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../supabase'
import { formatErrorMessage, withSupabaseRetry } from '../../utils/errorHandling'
import { lowMarkOf, type PartLowMark } from './lowMark'

// The column is ahead of the generated types until they regenerate after the push.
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
 * Every part that carries a mark. Marks are rare, since none is ever asked for, so this is one short read however
 * long the parts book is. Hand the rows to `marksByKey`. A seat that reads no row of the parts book gets none.
 */
export async function readLowMarks(): Promise<{ parts: PartLowMark[]; error: string | null }> {
  try {
    const rows = await withSupabaseRetry<PartLowMark[] | null>(() => db.from('material_parts').select('id, low_mark').not('low_mark', 'is', null).order('id').limit(1000), 'read the low marks')
    return { parts: rows ?? [], error: null }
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
