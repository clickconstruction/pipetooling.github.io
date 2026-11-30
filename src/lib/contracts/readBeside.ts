/**
 * What the signer reads, beside the words (punch list #459, step 3). The library's forms showed what was typed and
 * never what the signer reads, so seeing a paper as it goes took a save and a new tab (a walk of 2026-11-30). The
 * forms now draw the words through the function the signing page's own display uses, next to the box, as they are
 * typed. Pure: the words and the rule for the PDF's line.
 */
import type { ContractBodyFormat } from '../contractBodyFormat'

/** What the form shows: the box alone, the box with the signer's view, or the signer's view alone. */
export type WordsView = 'write' | 'both' | 'read'

export const WORDS_VIEWS: ReadonlyArray<{ view: WordsView; label: string }> = [
  { view: 'write', label: 'Write' },
  { view: 'both', label: 'Both' },
  { view: 'read', label: 'Read' },
]

export const READ_BESIDE_WORDS = {
  /** The name of the three presses, for a screen reader. */
  group: 'Show the words, what the signer reads, or both',
  heading: 'As the signer reads it',
  empty: 'Nothing to read yet. What you type shows here as the signer will read it.',
  /** Under the two panes when the words carry markup: the PDF takes it off. */
  pdfPrintsPlain: 'The signed PDF prints these words as plain paragraphs. A heading or a bold word shows on the signing page only.',
} as const

/**
 * Whether to say the PDF differs from the signing page. Plain text prints as it reads. HTML and Markdown lose their
 * headings and bold on the PDF, which reads every format as plain paragraphs (`contractBodyToPlainText`).
 */
export function pdfDiffersFromPage(format: ContractBodyFormat, hasWords: boolean): boolean {
  return hasWords && format !== 'plain'
}
