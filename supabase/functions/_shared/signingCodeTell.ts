/**
 * How whoever showed a signing code is told of a signature (punch list #458, step 7). The pick is kept on the code's
 * own row (`signing_codes.tell`) and read when a paper off that code is signed, so a pick changed while the code
 * shows holds for every signature after it.
 *
 *   - **Here** is not a pick: the window that shows the code always says who signed.
 *   - **Push** is on at the start, and **email** is off. Either can be turned on or off.
 *   - A push that finds no device of theirs is replaced by the email, so a person who picked nothing more is not
 *     told on the screen alone.
 *   - A text is not sent. The window draws that pick grey.
 *
 * A paper that came off no code, a link made by hand, is told by push and by email both, as before this.
 *
 * Pure and dependency-free: the window's own words read the same rules.
 */

/** A code's pick: which of the two ways reach whoever showed it. */
export interface CodeTell {
  push: boolean
  email: boolean
}

/** The pick a code starts on when its maker has never picked: a push, and no email. */
export const CODE_TELL_START: CodeTell = { push: true, email: false }

/** The four picks, as the window's list names them. */
export type CodeTellKey = 'push' | 'push_email' | 'email' | 'here'
export const CODE_TELL_KEYS: ReadonlyArray<CodeTellKey> = ['push', 'push_email', 'email', 'here']

/** A pick as it was posted or kept, or null when it is not one: both ways must be said, each yes or no. */
export function codeTellPosted(raw: unknown): CodeTell | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const { push, email } = raw as { push?: unknown; email?: unknown }
  return typeof push === 'boolean' && typeof email === 'boolean' ? { push, email } : null
}

/** A code's pick as its row keeps it. A row with none, or with something that is no pick, reads as the start. */
export function codeTell(kept: unknown): CodeTell {
  return codeTellPosted(kept) ?? CODE_TELL_START
}

export function codeTellKey(tell: CodeTell): CodeTellKey {
  if (tell.push) return tell.email ? 'push_email' : 'push'
  return tell.email ? 'email' : 'here'
}

/** The pick a key of the window's list stands for, or null for anything else. */
export function codeTellOfKey(key: unknown): CodeTell | null {
  if (key === 'push') return { push: true, email: false }
  if (key === 'push_email') return { push: true, email: true }
  if (key === 'email') return { push: false, email: true }
  if (key === 'here') return { push: false, email: false }
  return null
}

/** What a signature sends to whoever is told. */
export interface NoticePlan {
  push: boolean
  email: boolean
  /** The email goes in the push's place when the push finds no device. */
  emailIfNoDevice: boolean
}

/**
 * The plan for one signed paper. `tell` is the pick of the code the paper came off, read only when whoever is told
 * is the person who showed that code. Null is every other paper: both ways, as before the picks.
 */
export function noticePlan(tell: CodeTell | null | undefined): NoticePlan {
  if (!tell) return { push: true, email: true, emailIfNoDevice: false }
  return { push: tell.push, email: tell.email, emailIfNoDevice: tell.push && !tell.email }
}

/** Whether the email goes, once the push's outcome is known. */
export function noticeEmailGoes(plan: NoticePlan, push: string | null | undefined): boolean {
  return plan.email || (plan.emailIfNoDevice && push === 'no_device')
}

/** The paper's code and who showed it, as the notice reads them. */
export interface PaperCodeRead {
  shown_by?: string | null
  tell?: unknown
}

/** The pick that governs a notice to `tellerId`, or null: the paper is off no code, or someone else made its link since. */
export function tellForTeller(code: PaperCodeRead | null | undefined, tellerId: string): CodeTell | null {
  if (!code || !code.shown_by || code.shown_by !== tellerId) return null
  return codeTell(code.tell)
}

// The function's own admin client, as far as this file drives it. Loose on purpose, as the other shared files take it.
// deno-lint-ignore no-explicit-any
type Admin = { from(table: string): any }

/**
 * Read the pick for one signed paper and the person about to be told. Best effort: a paper off no code, or a read
 * that is refused, answers null, and the notice then goes both ways as it always did.
 */
export async function readPaperCodeTell(admin: Admin, documentId: string, tellerId: string): Promise<CodeTell | null> {
  try {
    const { data: paper, error: paperErr } = await admin.from('person_contract_documents').select('signing_code_id').eq('id', documentId).maybeSingle()
    if (paperErr) throw paperErr
    const codeId = (paper as { signing_code_id?: string | null } | null)?.signing_code_id ?? null
    if (!codeId) return null
    const { data: code, error: codeErr } = await admin.from('signing_codes').select('shown_by, tell').eq('id', codeId).maybeSingle()
    if (codeErr) throw codeErr
    return tellForTeller(code as PaperCodeRead | null, tellerId)
  } catch (e) {
    console.warn('signing code tell read skipped', documentId, e)
    return null
  }
}
