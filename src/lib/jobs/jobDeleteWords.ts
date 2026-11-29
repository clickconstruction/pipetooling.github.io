/**
 * A job's delete, in words (findings 543 to 545, a walk of one ZZ Test job deleted by its own press).
 *
 *   - The delete said nothing when it was done: the window closed. It says *Job … deleted.* now, and where the copy is,
 *     in the confirm's own words.
 *   - The confirm labelled the number **HCP:** on a job whose number is the app's own. A job shows its HCP number when
 *     it has one and its own number when it has none (`effectiveJobLedgerNumber`), so the label follows which.
 *   - The Edit tab's press and the confirm's press both read *Delete* alone. The confirm's press names what it
 *     deletes, and the Edit tab's press has a name that says *job*.
 *
 * Pure.
 */
import { effectiveJobLedgerNumber } from '../ledgerDisplayPrefixes'

type JobNumbers = { hcp_number?: string | null; click_number?: string | null }

/** How long Settings → Data & recovery → Recently deleted keeps a deleted job. */
export const DELETED_JOB_KEPT_DAYS = 90

/** The label over the number in the confirm: **HCP** for an HCP number, **Job number** for the app's own. */
export function jobDeleteNumberLabel(job: JobNumbers): string {
  return (job.hcp_number ?? '').trim() ? 'HCP' : 'Job number'
}

/** The confirm's press: *Delete job 1113*, or *Delete job* for a job with no number. */
export function jobDeletePressWords(job: JobNumbers): string {
  const number = effectiveJobLedgerNumber(job.hcp_number, job.click_number)
  return number ? `Delete job ${number}` : 'Delete job'
}

/** The Edit tab's press, by name. Its words stay *Delete*; three dots since it opens the confirm and deletes nothing. */
export const JOB_DELETE_EDIT_PRESS_NAME = 'Delete job…'

/** The line when the delete is done. */
export function jobDeletedWords(job: JobNumbers): string {
  const number = effectiveJobLedgerNumber(job.hcp_number, job.click_number)
  return `${number ? `Job ${number}` : 'Job'} deleted. A dev can put it back for ${DELETED_JOB_KEPT_DAYS} days from Recently deleted.`
}
