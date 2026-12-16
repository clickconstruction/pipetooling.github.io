/**
 * **What this save changes**, said before **Save** (punch list #459, step 4). The library's Edit form saved a paper's
 * words with no word on what changed: the change could be read only afterwards, between two versions on the paper's
 * own page. The form now compares the saved words with the typed ones as they are typed, by the rule **See what
 * changed** uses, and says who signed the words about to change. Pure: no React, no supabase.
 */
import { wordingChange, wordingChangeCounts, wordingChangeSummary } from './wordingChange'

export const SAVE_CHANGES_WORDS = {
  press: 'See what this save changes',
  close: 'Close what this save changes',
  /** The two wordings' names in the panel's heading: *From the saved words to what you typed*. */
  before: 'the saved words',
  after: 'what you typed',
  layoutOnly: 'This save changes the layout only. The words read the same.',
  reading: 'Reading who signed this paper…',
  nobodySigned: 'Nobody has signed this paper yet.',
  /** After the count of signers: what a save does to them. */
  keep: 'They keep the words they signed. Each signed copy says which version it carries.',
  seeSigners: 'See who signed',
  hideSigners: 'Hide who signed',
  tryAgain: 'Try again',
} as const

type Words = { body: string | null | undefined; format: string | null | undefined }

/** What a save would change: nothing, the layout alone, or paragraphs, counted as **See what changed** counts them. */
export type SaveChangeSaid = { kind: 'none' } | { kind: 'layout' } | { kind: 'words'; summary: Array<{ n: number; words: string }> }

export function saveChangeSaid(saved: Words, typed: Words): SaveChangeSaid {
  const summary = wordingChangeSummary(wordingChangeCounts(wordingChange(saved, typed)))
  if (summary.length > 0) return { kind: 'words', summary }
  const same = (saved.body ?? '').trim() === (typed.body ?? '').trim() && (saved.format ?? 'html') === (typed.format ?? 'html')
  return same ? { kind: 'none' } : { kind: 'layout' }
}

/** *6 people signed the words before this save.*, as its count and its words. */
export function signersBeforeSaveWords(n: number): { n: number; words: string } {
  return { n, words: n === 1 ? 'person signed the words before this save.' : 'people signed the words before this save.' }
}
