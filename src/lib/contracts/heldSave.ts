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
 * if the first try did land, the read finds the paper holding the form's own words and the save goes on.
 *
 * Pure: no React, no supabase.
 */
import type { ContractBookTemplateDocument } from './contractsLibraryIo'

/** The same moment, however each read wrote it down. */
export function sameStamp(a: string | null | undefined, b: string | null | undefined): boolean {
  if (a == null || b == null) return false
  if (a === b) return true
  const at = Date.parse(a)
  return !Number.isNaN(at) && at === Date.parse(b)
}

/** What the form is about to write, as the paper would hold it. */
export type WordsToSave = { name: string; body: string; format: string }

export type SaveVerdict =
  /** Write. `fresh` is the paper as just read, or null when the read found none. */
  | { kind: 'go'; fresh: ContractBookTemplateDocument | null }
  /** The paper was saved again since the form opened: hold the save and show both. */
  | { kind: 'held'; theirs: ContractBookTemplateDocument }

/**
 * Whether a save may write. `openedStamp` is the paper's last save as the form opened on it. `agreedStamp` is the
 * save the person was shown and chose to write over: a newer one still is held. A paper that already holds the
 * form's words is the form's own save, landed with its answer lost, so the save goes on and finishes.
 * A paper the read did not find is left to the save itself, which says so.
 */
export function saveVerdict(input: { fresh: ContractBookTemplateDocument | null; openedStamp: string | null; agreedStamp: string | null; mine: WordsToSave }): SaveVerdict {
  const { fresh, openedStamp, agreedStamp, mine } = input
  if (!fresh || fresh.updated_at == null || openedStamp == null) return { kind: 'go', fresh }
  if (sameStamp(fresh.updated_at, openedStamp) || sameStamp(fresh.updated_at, agreedStamp)) return { kind: 'go', fresh }
  const holdsMine = fresh.document_name === mine.name && (fresh.book_body_html ?? '') === mine.body && fresh.book_body_format === mine.format
  if (holdsMine) return { kind: 'go', fresh }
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
  mine: 'What your words change',
  mineNothing: 'Your words change none of these boxes.',
  keepCopy: 'Keep mine as a copy',
  keepCopyHelp: 'Keep mine as a copy opens a new paper on your words. This paper stays as that save left it.',
} as const

/** A save that never reached the server: the words a lost signal reads, in place of the shared sentence. */
export const SAVE_NOT_SENT_WORDS = {
  offline: 'Not saved. This computer has no signal. Your words are still in this form, and nothing is lost.',
  fallback: 'Save failed',
} as const
