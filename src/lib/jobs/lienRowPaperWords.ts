/**
 * The words that name a To do row's paper (v2.9335, punch list #460, call 11; Taunya's words of 2026-11-30: *things
 * like "Window Closed" doesn't well specify if it's for a lien or a notice*).
 *
 * A row's chip said *Notice*, *Affidavit* or *Retainage*, and a row that stood for several said *Notices* or *Run*.
 * None of those says which notice, and a reminder on a notice already mailed read as a notice still to send. The
 * chip now says the paper in plain words, the same words on a computer and a phone:
 *
 * - *Monthly notice*: the § 53.056 notice, at every step from its owner to its mail numbers.
 * - *Reminder on a notice*: what follows a notice that went out. The plain reminder, the attorney's letter and
 *   what they promised.
 * - *Lien affidavit*: the § 53.052 affidavit, the copies of a filed one among them.
 * - *Retainage*: retainage the job's bills or notes show that nobody recorded. No paper exists yet.
 * - *Retainage notice*: the § 53.057 notice's own steps.
 * - *Release of a lien*: a paid lien's release, its stamped copy and the wait on the bank.
 * - *Lien in place*: a filed lien whose suit day is near. The card was written before that row was (v2.9207), so
 *   the words are the step card's own.
 *
 * A row that stands for several papers, a run or a fold, says its paper in the singular as a row of one does: the
 * row's own words carry the count.
 *
 * Pure: a row in, the paper and its words out.
 */
import type { LienNextUpRow } from './lienNextUp'

/** The papers a row can be about. Finer than a row's `kind`: a notice and its reminder are one kind and two papers. */
export type LienRowPaper = 'notice' | 'reminder' | 'affidavit' | 'retainage' | 'retainage_notice' | 'release' | 'suit'

export const LIEN_ROW_PAPER_WORDS: Record<LienRowPaper, string> = {
  notice: 'Monthly notice',
  reminder: 'Reminder on a notice',
  affidavit: 'Lien affidavit',
  retainage: 'Retainage',
  retainage_notice: 'Retainage notice',
  release: 'Release of a lien',
  suit: 'Lien in place',
}

/** The acts that follow a notice already mailed: the row is about the reminder, not about a notice to send. */
const AFTER_A_NOTICE: ReadonlyArray<LienNextUpRow['action']> = ['courtesy', 'letter_two', 'promise']

/** The paper a row is about. */
export function lienRowPaper(row: Pick<LienNextUpRow, 'kind' | 'action'>): LienRowPaper {
  if (row.kind === 'notice') return AFTER_A_NOTICE.includes(row.action) ? 'reminder' : 'notice'
  if (row.kind === 'retainage') return row.action === 'record_retainage' ? 'retainage' : 'retainage_notice'
  return row.kind
}

/** The words a row's chip says for its paper. */
export function lienRowPaperWords(row: Pick<LienNextUpRow, 'kind' | 'action'>): string {
  return LIEN_ROW_PAPER_WORDS[lienRowPaper(row)]
}

/**
 * The width a computer's row keeps for its chip, in px. The longest chip, *Reminder on a notice* with its tick,
 * measures 146 px, so every paper's words fit on one line with a tick or a count of blanks beside them. It was
 * 84 px, the width of *Affidavit* and a count.
 */
export const LIEN_ROW_PAPER_WIDTH_PX = 152
