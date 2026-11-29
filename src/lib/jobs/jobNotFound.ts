import { jobPapersPromptOnlyRole } from './jobPapers'

/**
 * The job window's words when it cannot read a job (punch list #439, finding 12). For the crew a job that waits on a
 * paper is shut to that read. The lock is read apart, and on a slow signal the app answers that no job is locked, so
 * nobody is shut out of work: the window then says *not found* with no card. The line under it says what may be true
 * and offers the one press that settles it. It reads the lock again, then the job.
 */
export const JOB_NOT_FOUND_WORDS = {
  line: 'Job not found or you do not have access.',
  hint: 'This job may be waiting on a paper you sign. Check again to bring the paper up.',
  again: 'Check again',
  checking: 'Checking…',
} as const

/** Whether the line under *not found* is drawn: for the people the database holds, never for the office, whom it does not. */
export function jobNotFoundOffersCheck(error: string | null | undefined, role: string | null | undefined): boolean {
  return error === JOB_NOT_FOUND_WORDS.line && role != null && role !== '' && !jobPapersPromptOnlyRole(role)
}
