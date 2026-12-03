/**
 * The write behind **Call counsel ›** (v2.9207, punch list #472 step 8; the facts and every word are
 * `lienCounselCalled.ts`). One update of the affidavit row's `fields`, read fresh first and every other field kept
 * (`patchAffidavitFields`). A row that is gone, voided or not an affidavit is refused in words and nothing is written.
 */
import { counselCalledPatch, type CounselCalled } from './lienCounselCalled'
import { patchAffidavitFields } from './lienLapsedAnswerIo'

/** Keep the call on the lien, or take it off with null. Throws with the reason when the row cannot take it. */
export async function keepCounselCalled(affidavitId: string, call: CounselCalled | null): Promise<void> {
  await patchAffidavitFields(affidavitId, (fields) => counselCalledPatch(fields, call), 'call to counsel')
}
