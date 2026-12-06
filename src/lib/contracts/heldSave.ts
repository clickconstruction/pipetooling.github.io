/**
 * A save that reads the paper first (punch list #459, step 5, its second part).
 *
 * The library's Edit form wrote its words over whatever the paper held. Two people in one paper, or one person in
 * two tabs, and the second save replaced the first with no word said. The form now reads the paper just before it
 * writes. A paper saved again since the form opened holds the save and shows both sets of changes. Nothing is
 * merged: **Save mine over that save** writes the form's words, and the other save's name, words, format and
 * version date stay in the paper's history, which keeps every wording (`contract_text_versions`). Its tags, link
 * and audience are not in that history: **See both sets of changes** shows them before the press.
 *
 * The read is the client's, a moment before the write, so two saves in that moment can still cross. The card's
 * later step puts the same check inside the save function.
 *
 * A save with no signal keeps the form and its words and says why (`SAVE_NOT_SENT_WORDS`). Trying again is safe:
 * if the first try did land, the read finds the paper holding every box as the form holds it and the save goes on.
 * It is tried again only at the person's own press: a save that ran by itself would close the form under a typist.
 *
 * Pure: no React, no supabase.
 */
import type { ContractBookTemplateDocument } from './contractsLibraryIo'
import type { LibraryFormFields } from './libraryUnsaved'
import { paperFormFields } from './typedWords'

/** The same moment, however each read wrote it down. */
export function sameStamp(a: string | null | undefined, b: string | null | undefined): boolean {
  if (a == null || b == null) return false
  if (a === b) return true
  const at = Date.parse(a)
  return !Number.isNaN(at) && at === Date.parse(b)
}

/** The Tags box as a set: the order and the spaces between two tags say nothing. */
const tagSet = (box: string): string => [...new Set(box.split(',').map((t) => t.trim()).filter(Boolean))].sort().join(',')

/**
 * True when the paper already holds every box as the form is about to write it, so a save changes nothing a
 * person can see. `mine` is the form as the paper would hold it: the name trimmed, the words as a save keeps them,
 * the Tags box without the tags the app keeps for itself. The audience is written by a second call after the save
 * function, so a paper that still reads the audience the form opened on is the form's own save, half landed.
 */
export function paperHoldsForm(fresh: ContractBookTemplateDocument, mine: LibraryFormFields, openedAudience: string | null): boolean {
  const held = paperFormFields(fresh)
  return (
    held.name === mine.name &&
    held.body === mine.body &&
    held.format === mine.format &&
    tagSet(held.tags) === tagSet(mine.tags) &&
    held.secrecy === mine.secrecy &&
    held.link === mine.link &&
    held.versionDate === mine.versionDate &&
    (held.template ?? false) === (mine.template ?? false) &&
    (held.audience === mine.audience || held.audience === openedAudience)
  )
}

export type SaveVerdict =
  /** Write. `fresh` is the paper as just read, or null when the read found none. */
  | { kind: 'go'; fresh: ContractBookTemplateDocument | null }
  /** The paper was saved again since the form opened: hold the save and show both. */
  | { kind: 'held'; theirs: ContractBookTemplateDocument }

/**
 * Whether a save may write. `openedStamp` is the paper's last save as the form's words were typed over it: the
 * paper the form opened on, or for words kept on the computer the paper they were first typed over. `agreedStamp`
 * is the save the person was shown and chose to write over: a newer one still is held. A paper that already holds
 * every box as the form holds it is the form's own save, landed with its answer lost, so the save goes on and
 * finishes. Every box, not the words alone: a save that changed only a tag, the link or a tick is held too, since
 * the paper's history keeps none of those. A paper the read did not find is left to the save itself, which says so.
 */
export function saveVerdict(input: { fresh: ContractBookTemplateDocument | null; openedStamp: string | null; agreedStamp: string | null; mine: LibraryFormFields; openedAudience: string | null }): SaveVerdict {
  const { fresh, openedStamp, agreedStamp, mine, openedAudience } = input
  if (!fresh || fresh.updated_at == null || openedStamp == null) return { kind: 'go', fresh }
  if (sameStamp(fresh.updated_at, openedStamp) || sameStamp(fresh.updated_at, agreedStamp)) return { kind: 'go', fresh }
  if (paperHoldsForm(fresh, mine, openedAudience)) return { kind: 'go', fresh }
  return { kind: 'held', theirs: fresh }
}

/** The panel of a held save. A value stands apart from its sentence, so the screen draws it alone. */
export const HELD_SAVE_WORDS = {
  /** *Not saved. This paper was saved again on* **Dec 4 at 2:16 PM**, *after you opened it.* */
  lead: 'Not saved. This paper was saved again on',
  leadTail: 'after you opened it.',
  safe: 'Your words are still in this form. Nothing is lost.',
  saveOver: 'Save mine over that save',
  saveOverHelp: 'Save mine over that save writes your words. The other save’s words stay in the paper’s history.',
  seeBoth: 'See both sets of changes',
  hideBoth: 'Hide both sets of changes',
  theirs: 'What that save changed',
  theirsNothing: 'That save changed none of these boxes.',
  /** For words typed before that save and kept on the computer: the paper they were typed over is not at hand. */
  theirsUnknown: 'Your words were typed before that save, so what it changed is not listed. The list shows what your words change in the paper as it stands.',
  mine: 'What your words change',
  mineNothing: 'Your words change none of these boxes.',
  keepCopy: 'Keep mine as a copy',
  keepCopyHelp: 'Keep mine as a copy opens a new paper on your words. This paper stays as that save left it.',
} as const

/** A save that never reached the server: the words a lost signal reads, in place of the shared sentence. */
export const SAVE_NOT_SENT_WORDS = {
  offline: 'Not saved. This computer has no signal. Your words are still in this form, and nothing is lost.',
  fallback: 'Save failed',
  /** The paper is gone (finding 907, v2.9410): the save function's own words were a developer's, and named no way on. */
  gone: 'Not saved. This paper was deleted after you opened it. Your words are still in this form.',
  goneCopy: 'Keep mine as a copy saves them as a new paper.',
} as const

/**
 * True when a save was refused because its paper is no longer there: the save function raises
 * *Contract template document not found* for a paper deleted since the form opened.
 */
export function savePaperGone(error: unknown): boolean {
  const said = error instanceof Error ? error.message : typeof error === 'object' && error != null && 'message' in error ? String((error as { message: unknown }).message ?? '') : typeof error === 'string' ? error : ''
  return /contract template document not found/i.test(said)
}
