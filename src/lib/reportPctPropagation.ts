import { reportCompletionPercent } from './jobChargesTimeline'

/**
 * The note appended to the "N% complete — <note>" thread body when a report's
 * completion percent is mirrored into jobs_ledger.pct_complete (v2.1833).
 */
export const REPORT_PCT_PROPAGATION_NOTE = 'from field report'

/**
 * After a job report saves, decide what to write to jobs_ledger.pct_complete.
 * Returns the percent to propagate, or null to skip: the report carries no
 * completion percent (or it doesn't parse), or it matches the job's current
 * value — an unchanged write would still post a redundant "N% complete"
 * thread note. Downward corrections DO propagate (the report is the field's
 * newest statement, same rule as the My Schedule stepper).
 *
 * Blank is not 0 (v2.9735, finding 1110): a report on a job with no percent
 * yet files 0 when nothing moved, by its lines or by an untouched slider, and
 * that 0 says nothing new. So a 0 onto a job with no percent is skipped: the
 * job stays blank and no "0% complete" note is posted. A 0 onto a job that
 * holds a number is still a correction and goes through.
 */
export function reportPctToPropagate(
  fieldValues: Record<string, unknown> | null | undefined,
  currentPct: number | null | undefined,
): number | null {
  const pct = reportCompletionPercent(fieldValues)
  if (pct == null) return null
  if (currentPct == null) return pct === 0 ? null : pct
  if (Number(currentPct) === pct) return null
  return pct
}
