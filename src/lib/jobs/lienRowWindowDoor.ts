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
 * have none. The window opens on the row's own paper: a notice's tab, an affidavit's, and since v2.9276 (punch list
 * #486, finding 848) the Retainage tab for a retainage notice, which reads the notice and keeps the door to the desk.
 * Until then that row opened the window on its first tab, the Demand letter. Since v2.9356 (finding 882) a release
 * row's door is the release's: the window opens on Release of record, on the row's own filed lien. Until then it
 * opened on the Lien affidavit tab, and on a job with two liens it named neither. Since v2.9363 (finding 891) a
 * *Lien in place* row, the one that says counsel is due, opens on the Lien affidavit tab: its paper is the filed
 * lien. Until then it fell to the notice's tab with every kind the kernel did not name.
 *
 * Pure: a row in, the door or null out.
 */
import type { LienNextUpRow } from './lienNextUp'

/** The door's words on the row. */
export const LIEN_ROW_WINDOW_DOOR_WORDS = 'Lien window ›'

export type LienRowWindowDoor = {
  jobId: string
  /** The row's own paper: the window opens on its tab (`retainage` on the Retainage tab since v2.9276, `release` on Release of record since v2.9356). */
  paper: 'notice' | 'affidavit' | 'retainage' | 'release'
  /** A release row's filed lien (Payoffs' `affidavitId`), which Release of record opens on. Null on every other row, and on a release row that names none. */
  lienId: string | null
  words: string
  /** What a screen reader says: the words alone would be the same on every row. */
  label: string
}

/** The door a row carries to its job's Lien window; null for a row that stands for no one job. */
export function lienRowWindowDoor(row: Pick<LienNextUpRow, 'jobId' | 'jobs' | 'kind' | 'title' | 'lienId'>): LienRowWindowDoor | null {
  if (!row.jobId || row.jobs?.length) return null
  const paper = row.kind === 'affidavit' || row.kind === 'suit' ? 'affidavit' : row.kind === 'release' ? 'release' : row.kind === 'retainage' ? 'retainage' : 'notice'
  return { jobId: row.jobId, paper, lienId: paper === 'release' ? (row.lienId ?? null) : null, words: LIEN_ROW_WINDOW_DOOR_WORDS, label: `Open the Lien window for ${row.title}` }
}
