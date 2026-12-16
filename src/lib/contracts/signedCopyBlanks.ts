/**
 * A copy's words as the app shows them (punch list #457, step 2). A copy keeps the library's words as they are, with
 * each blank as a key in braces, and a signed copy keeps what each blank read beside them, in `blank_values`. So a
 * window that shows a signed copy fills the blanks from those kept values, as the signed PDF prints them. A copy not
 * yet signed keeps none, and its words show as written. Pure.
 */
import { keptBlankValues } from '../../../supabase/functions/_shared/paperBlankValues'
import { fillPlainBlanks } from './plainPaperBlanks'

/** A copy's words with each blank filled from the values its signature kept. Words with no blank come back as they are. */
export function signedCopyWords(body: string | null | undefined, format: string | null | undefined, blankValues: unknown): string | null {
  if (body == null) return null
  return fillPlainBlanks(body, keptBlankValues(blankValues), format).body
}
