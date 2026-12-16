/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Who made a paper's signing link by hand, kept on the paper's own row (punch list #458, step 2).
 *
 * A paper that goes by email keeps who pressed **Send email** in the kept copy of that email, and accept-contract
 * tells that person when it is signed (punch list #439). A link made with **Show the signing link**, texted or shown
 * as a code, kept nobody, so nobody heard. The row now keeps the maker and the moment, in `link_made_by` and
 * `link_made_at` (`20261130081355_paper_link_made_by.sql`): set when a link is made with nothing emailed, or when the
 * email did not go and the office is left holding the link, and cleared when an email goes after.
 *
 * The mark is written after the link is made, by itself and best effort, and read the same way: a database behind the
 * migration has no such columns, and a link must never fail to be made, or a signature to be told of, because of it.
 *
 * Pure but for `markPaperLinkMaker` and `readPaperLinkMaker`, which take the admin client they are handed. Tested
 * under vitest.
 */

/** How a send ended, for the mark: the office holds a link to hand over, or an email went. */
export type PaperLinkOutcome = 'link' | 'emailed'

/** What the row keeps after a send: the maker and the moment for a link handed over, nothing once an email went. */
export function paperLinkMakerPatch(outcome: PaperLinkOutcome, userId: string | null | undefined, nowIso: string): { link_made_by: string | null; link_made_at: string | null } {
  const maker = (userId ?? '').trim()
  return outcome === 'link' && maker ? { link_made_by: maker, link_made_at: nowIso } : { link_made_by: null, link_made_at: null }
}

/**
 * Who is told that a paper is signed: whoever made its link by hand when the row keeps one, since that link is the
 * one that works, else whoever sent its email. Null when the paper keeps neither.
 */
export function paperSignedTeller(args: { linkMadeBy: string | null | undefined; sentBy: string | null | undefined }): { userId: string; by: 'link' | 'email' } | null {
  const maker = (args.linkMadeBy ?? '').trim()
  if (maker) return { userId: maker, by: 'link' }
  const sender = (args.sentBy ?? '').trim()
  return sender ? { userId: sender, by: 'email' } : null
}

// The function's own admin client, as far as this file drives it. Loose on purpose, as the other shared files take it.
// deno-lint-ignore no-explicit-any
type Admin = { from(table: string): any }

/**
 * Write the mark on one paper. Best effort: a refusal is logged and answered `false`, and nothing is thrown, so the
 * send's own answer stands whatever happens here.
 */
export async function markPaperLinkMaker(admin: Admin, documentId: string, outcome: PaperLinkOutcome, userId: string | null | undefined, nowIso: string = new Date().toISOString()): Promise<boolean> {
  try {
    const { error } = await admin.from('person_contract_documents').update(paperLinkMakerPatch(outcome, userId, nowIso)).eq('id', documentId)
    if (error) {
      console.warn('paper link maker mark skipped', documentId, error)
      return false
    }
    return true
  } catch (e) {
    console.warn('paper link maker mark skipped', documentId, e)
    return false
  }
}

/** Who made one paper's link by hand, or null: none kept, or the read was refused, as on a database behind the migration. */
export async function readPaperLinkMaker(admin: Admin, documentId: string): Promise<string | null> {
  try {
    const { data, error } = await admin.from('person_contract_documents').select('link_made_by').eq('id', documentId).maybeSingle()
    if (error) {
      console.warn('paper link maker read skipped', documentId, error)
      return null
    }
    return ((data as { link_made_by?: string | null } | null)?.link_made_by ?? '').trim() || null
  } catch (e) {
    console.warn('paper link maker read skipped', documentId, e)
    return null
  }
}
