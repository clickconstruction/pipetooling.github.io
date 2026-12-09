/**
 * The job's number as the questions after Create Job write it (punch list #491, the live walk's
 * third note): the trade's letters, as every other screen writes the job.
 *
 * The questions read their job through `job_account_job_identity`, which an estimator may call
 * and which carries no trade. The trade is a second read of the job's own row, and a caller
 * who may not read that row gets the number alone, never a guessed letter.
 */
import {
  effectiveJobLedgerNumber,
  formatJobLedgerNumberLabel,
  resolveJobLedgerPrefix,
  type LedgerPrefixMap,
} from './ledgerDisplayPrefixes'

/** A job's service type id, `null` when the job has none, `undefined` when its row was not read. */
export type NewJobTrade = string | null | undefined

type NumberedJob = { hcp_number: string | null; click_number: string | null }

/** "JP9302" when the trade was read, "9302" when it was not, "—" for a job with no number yet. */
export function newJobQuestionNumber(job: NumberedJob, trade: NewJobTrade, prefixes: LedgerPrefixMap): string {
  if (trade === undefined) return effectiveJobLedgerNumber(job.hcp_number, job.click_number) || '—'
  return formatJobLedgerNumberLabel(resolveJobLedgerPrefix(trade, prefixes), job.hcp_number, job.click_number)
}

/** "JP9302 · ZZ Test job": the number, then the job's name, the fallback name, or a dash. */
export function newJobQuestionLabel(
  job: NumberedJob & { job_name: string | null },
  trade: NewJobTrade,
  prefixes: LedgerPrefixMap,
  nameFallback?: string | null,
): string {
  const name = (job.job_name ?? '').trim() || (nameFallback ?? '').trim() || '—'
  return `${newJobQuestionNumber(job, trade, prefixes)} · ${name}`
}
