/**
 * Taking a job out of a development whose secrecy is on (punch list #439). Pure.
 *
 * A development's secrecy shuts the jobs that are in the development (`site_secrecy_sync`,
 * `20261127052337_site_secrecy.sql`). The moment a job's development changes, a trigger takes the site's paper off
 * it, and the job opens to everyone, signed or not. The job form's **Development** pick did that with no question.
 * This file says when the form asks first, and in what words. The read is `secretDevelopmentsIo.ts`.
 */
import type { ConfirmDialogOptions } from '../confirmDialogPress'

/**
 * True when changing a saved job's development would take it out of a development whose secrecy is on. A job that
 * is not saved yet is in no site. Picking the same development again changes nothing. A development whose secrecy
 * is off, or was never read, asks nothing: the question is a help, and a failed read never holds a save.
 */
export function leavesSecretDevelopment(args: { saved: boolean; from: string | null | undefined; to: string | null | undefined; secretIds: ReadonlySet<string> }): boolean {
  const from = (args.from ?? '').trim()
  const to = (args.to ?? '').trim()
  return args.saved && from !== '' && from !== to && args.secretIds.has(from)
}

/** The development as the question names it. A development with no name is *this development*. */
const named = (name: string | null | undefined): string => (name ?? '').trim() || 'this development'

/**
 * The question. Its button names the act and what it does. It is a red confirm, so it opens on the press that keeps
 * the job in: Enter keeps the job shut.
 */
export function leaveSecretConfirm(developmentName: string | null | undefined): ConfirmDialogOptions {
  const dev = named(developmentName)
  return {
    title: `Take this job out of ${dev}?`,
    message: `Secrecy is on for ${dev}. Out of it, this job opens at once to everyone, signed or not. The site’s paper comes off this job.`,
    confirmLabel: 'Take it out and open the job',
    cancelLabel: 'Keep it in',
    danger: true,
  }
}
