/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Whether a paper's *Please sign* email went, kept on the paper's own row (punch list #439, finding 513's row half).
 *
 * send-contract-for-signature marks a row `sent` once its signing link is made, then hands the email to the mail
 * service. When the service refuses it, the row said nothing, so the paper's line read *Sent* for a paper nobody was
 * written to. The row now keeps the moment the email last did not go, in `email_failed_at`
 * (`20261130035956_paper_email_did_not_go.sql`): set when the mail does not go, cleared when a later one does or when
 * a link is made to hand over by hand.
 *
 * The mark is written after the send, by itself and best effort: a database behind the migration has no such column,
 * and a send must never fail, or a link never be made, because the mark could not be written.
 *
 * Pure but for `markPaperEmail`, which takes the admin client it is handed. Tested under vitest.
 */

/** The column on `person_contract_documents`. */
export const PAPER_EMAIL_FAILED_COLUMN = 'email_failed_at'

/** How a send ended, for the mark: the email went, it did not, or a link was made with no email asked for. */
export type PaperEmailOutcome = 'emailed' | 'not-emailed' | 'link'

/**
 * What the row keeps after a send: the moment the email did not go, or nothing once one went or a link was handed over.
 *
 * A paper whose email did not go is also not reminded (punch list #439, the reminders to an outside company): nobody
 * was written to, and each reminder makes a new link, which would end the one the office copied from the window and
 * handed over by hand. So its next reminder is cleared with the mark. A later email that goes sets it again, in the
 * send's own write.
 */
export function paperEmailFailedPatch(outcome: PaperEmailOutcome, nowIso: string): { email_failed_at: string | null; next_reminder_at?: null } {
  return outcome === 'not-emailed' ? { email_failed_at: nowIso, next_reminder_at: null } : { email_failed_at: null }
}

// The function's own admin client, as far as this file drives it. Loose on purpose, as the other shared files take it.
// deno-lint-ignore no-explicit-any
type Admin = { from(table: string): any }

/**
 * Write the mark on one paper. Best effort: a refusal is logged and answered `false`, and nothing is thrown, so the
 * send's own answer stands whatever happens here.
 */
export async function markPaperEmail(admin: Admin, documentId: string, outcome: PaperEmailOutcome, nowIso: string = new Date().toISOString()): Promise<boolean> {
  try {
    const { error } = await admin.from('person_contract_documents').update(paperEmailFailedPatch(outcome, nowIso)).eq('id', documentId)
    if (error) {
      console.warn('paper email mark skipped', documentId, error)
      return false
    }
    return true
  } catch (e) {
    console.warn('paper email mark skipped', documentId, e)
    return false
  }
}
