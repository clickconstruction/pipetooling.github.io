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

/** The marks are read again once the last read is this old. */
export const LOW_MARKS_STALE_MS = 5 * 60_000

let kept: { parts: PartLowMark[]; at: number } | null = null
let reading: Promise<{ parts: PartLowMark[]; error: string | null }> | null = null

/**
 * The marks as the Running low lists read them: one read shared by every list of this visit to the app, and read
 * again once it is five minutes old. A read that failed is not kept, so the next list asks again. Keeping a mark on
 * a part's window forgets what was read, so the list a person opens next shows it.
 */
export function readLowMarksShared(now: number = Date.now(), read: () => Promise<{ parts: PartLowMark[]; error: string | null }> = readLowMarks): Promise<{ parts: PartLowMark[]; error: string | null }> {
  if (kept && now - kept.at < LOW_MARKS_STALE_MS) return Promise.resolve({ parts: kept.parts, error: null })
  if (reading) return reading
  const mine = read()
    .then((r) => {
      if (!r.error && reading === mine) kept = { parts: r.parts, at: now }
      return r
    })
    .finally(() => {
      if (reading === mine) reading = null
    })
  reading = mine
  return mine
}

/** The marks last read in this visit, for a list's first draw. Null before any read answered. */
export function lowMarksKept(): PartLowMark[] | null {
  return kept?.parts ?? null
}

/** Forgets the marks read: after a mark was kept, and before a test. A read on its way is not kept either. */
export function forgetLowMarks(): void {
  kept = null
  reading = null
}

/** Keeps a part's mark, or clears it with none. Answers why when the database refused. */
export async function saveLowMark(partId: string, mark: number | null): Promise<string | null> {
  try {
    await withSupabaseRetry<null>(() => db.from('material_parts').update({ low_mark: mark }).eq('id', partId), 'keep the part’s low mark')
    forgetLowMarks()
    return null
  } catch (e) {
    return formatErrorMessage(e, 'The low mark was not kept.')
  }
}
