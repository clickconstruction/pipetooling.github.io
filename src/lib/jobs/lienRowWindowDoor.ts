/**
 * The door from a To do row to its job's Lien window (v2.9131, punch list #460; the owner's words of 2026-12-01:
 * *Yes to the Lien window door*).
 *
 * The walk of 2026-12-01 found that a row on a computer's Lien desk had no way to the Lien window, the one place
 * that holds every lien paper of a job. A row's press does the row's own act and its title opens the job. A phone
 * already has the door, on the job's own screen (`lienPhoneJobScreen.ts`).
 *
 * The door is words in the link colour at the end of the row's second line, so the row keeps its height and its one
 * press. A row of one job has it. A run and a fold stand for several jobs, each a door of its own in the fold, and
 * have none. The window opens on the row's own paper where it has a tab for it: a notice's, an affidavit's. It has no
 * tab for a retainage notice, which is drafted and sent on the desk, so that row opens the window on its first tab, the
 * Demand letter (finding 848: the words said *its own paper* for every row).
 *
 * Pure: a row in, the door or null out.
 */
import type { LienNextUpRow } from './lienNextUp'

/** The door's words on the row. */
export const LIEN_ROW_WINDOW_DOOR_WORDS = 'Lien window ›'

export type LienRowWindowDoor = {
  jobId: string
  /** The row's own paper. The window opens on a notice's tab or an affidavit's; for `retainage` it has no tab and opens on its first. */
  paper: 'notice' | 'affidavit' | 'retainage'
  words: string
  /** What a screen reader says: the words alone would be the same on every row. */
  label: string
}

/** The door a row carries to its job's Lien window; null for a row that stands for no one job. */
export function lienRowWindowDoor(row: Pick<LienNextUpRow, 'jobId' | 'jobs' | 'kind' | 'title'>): LienRowWindowDoor | null {
  if (!row.jobId || row.jobs?.length) return null
  const paper = row.kind === 'affidavit' || row.kind === 'release' ? 'affidavit' : row.kind === 'retainage' ? 'retainage' : 'notice'
  return { jobId: row.jobId, paper, words: LIEN_ROW_WINDOW_DOOR_WORDS, label: `Open the Lien window for ${row.title}` }
}
