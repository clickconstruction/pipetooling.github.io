/**
 * The write behind a lapsed lien's answer (v2.9201, punch list #472 step 7; the facts and every word are
 * `lienLapsedAnswer.ts`). One update of the affidavit row's `fields`, with every other field kept.
 *
 * The row's `fields` are read fresh before the write. A screen's copy can be minutes old, and a whole-fields write
 * from an old copy would take off a fact someone else kept on the lien in between (the day a release was asked for,
 * the bank's confirmation). A row that is gone, voided or not an affidavit is refused in words and nothing is written.
 */
import { supabase } from '../supabase'
import { withSupabaseRetry } from '../../utils/errorHandling'
import { lapsedAnswerPatch, type LapsedAnswer } from './lienLapsedAnswer'

export const LAPSED_LIEN_GONE = 'This lien is no longer on record as filed. Close the window and read the desk again.'

/**
 * One change to a filed lien's own `fields`, read fresh and written back whole. Shared by every fact a person states
 * on a lien after it is filed (a lapsed lien's answer here, the call to counsel in `lienCounselCalledIo.ts`).
 */
export async function patchAffidavitFields(affidavitId: string, patch: (fields: unknown) => Record<string, unknown>, what: string): Promise<void> {
  const read = await withSupabaseRetry(
    () => supabase.from('job_lien_filings').select('id, kind, voided_at, fields').eq('id', affidavitId).maybeSingle(),
    `${what}: read the lien first`,
  )
  const row = read as { kind: string; voided_at: string | null; fields: unknown } | null
  if (!row || row.kind !== 'affidavit' || row.voided_at) throw new Error(LAPSED_LIEN_GONE)
  await withSupabaseRetry(() => supabase.from('job_lien_filings').update({ fields: patch(row.fields) } as never).eq('id', affidavitId), `${what}: keep it`)
}

/** Keep the answer on the lien, or take it off with null. Throws with the reason when the row cannot take it. */
export async function keepLapsedAnswer(affidavitId: string, answer: LapsedAnswer | null): Promise<void> {
  await patchAffidavitFields(affidavitId, (fields) => lapsedAnswerPatch(fields, answer), 'lapsed lien answer')
}
