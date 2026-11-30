/**
 * **Change the words for this send only** (the contract editor's design of 2026-11-29, change 6, the owner's "Build
 * all of it"). Pure: no React, no supabase.
 *
 * A paper for one company sometimes needs a few words changed that no other company should get. Until now that meant
 * **Edit** on the library's paper, which changes it for everyone, or a new library paper for one send. Here the
 * sender changes the words of the one copy that is about to go. The library's paper is never touched.
 *
 * The copy still names the paper it came from. Its words are no kept wording of that paper, so the database names no
 * wording for it (`applied_text_version_id` stays null, v2.8981), and the paper's **History** lists the copy as
 * *words changed for this send*. Nothing else marks it.
 *
 * The words keep the library paper's format: the editor shows them as the library's own editor does.
 */
import { type ContractBodyFormat, normalizeContractBodyForSave } from '../contractBodyFormat'
import type { QuickSendPlan, QuickSendSource } from '../contractsQuickSend'

export const WORDS_FOR_THIS_SEND = {
  press: 'Change the words for this send only',
  title: 'The words for this send',
  lead: 'Only this copy changes. The library’s paper stays as it is.',
  historySays: 'The paper’s History will list this copy as words changed for this send.',
  keep: 'Keep these words',
  cancel: 'Cancel',
  changedLine: 'This copy goes with words changed for this send.',
  again: 'Change them again',
  putBack: 'Put the library’s words back',
} as const

const trimmed = (s: string | null | undefined): string => (s ?? '').trim()

/** Whether what is typed differs from the library's words. The same words are no change, and nothing is kept. */
export function wordsForThisSendChanged(libraryWords: string | null | undefined, typed: string): boolean {
  return trimmed(libraryWords) !== trimmed(typed)
}

/** Why **Keep these words** cannot go, or null when it can. */
export function wordsForThisSendRefusal(typed: string, format: ContractBodyFormat): string | null {
  if (!trimmed(typed)) return 'Type the words this copy goes with. A paper with no words cannot be sent.'
  if (normalizeContractBodyForSave(typed, format) == null) return 'These words have nothing a signer could read. Type the words this copy goes with.'
  return null
}

/**
 * What **Keep these words** hands up: the words as they are stored, or null when they are the library's own, so the
 * send goes as it would have with no change.
 */
export function wordsKeptForThisSend(libraryWords: string | null | undefined, typed: string, format: ContractBodyFormat): string | null {
  if (!wordsForThisSendChanged(libraryWords, typed)) return null
  const stored = normalizeContractBodyForSave(typed, format)
  if (stored == null || !wordsForThisSendChanged(libraryWords, stored)) return null
  return stored
}

/**
 * A send's source with the words kept for this send in place of the library's. The paper it came from, its format and
 * its link stay as they were. `words` null hands the source back untouched.
 */
export function sourceWithWordsForThisSend<T extends { signingBodyHtml: string | null }>(source: T, words: string | null): T {
  return words == null ? source : { ...source, signingBodyHtml: words }
}

/** A send's source that is a Contract library paper. */
export type BookSendSource = Extract<QuickSendSource, { kind: 'book' }>

/**
 * The source whose words a send may change: a library paper with words of its own. Null for a form, whose boxes are
 * its pages, for a paper that is a link alone, and for a paper only a person's copy holds.
 */
export function changeableSendSource(source: QuickSendSource | null | undefined, isForm: boolean): BookSendSource | null {
  if (!source || source.kind !== 'book' || isForm) return null
  return trimmed(source.signingBodyHtml) ? source : null
}

/**
 * The plan a send follows once words are kept for it. A send that writes its own row writes it with those words. A
 * send that would reuse the person's unsigned copy fills that same copy with them, so no second row is made. With
 * nothing kept, and for a plan with nothing to send, the plan is handed back as it was.
 */
export function planWithWordsForThisSend(plan: QuickSendPlan, source: BookSendSource, words: string | null): QuickSendPlan {
  if (words == null || plan.kind === 'no-content') return plan
  const changed = sourceWithWordsForThisSend(source, words)
  return plan.kind === 'insert' ? { kind: 'insert', source: changed } : { kind: 'fill', docId: plan.docId, source: changed }
}
