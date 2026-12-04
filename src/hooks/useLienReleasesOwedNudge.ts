import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { todayYmdInAppTz } from '../utils/dateUtils'
import {
  appliedByInvoiceIdFromPayments,
  buildLienUnconditionalQueue,
  owedLienReleasesByJob,
  summarizeLienUnconditionalOwed,
  lienReleasesOnJobs,
  liveLienReleases,
  type JobLienReleaseRow,
  type LienQueueJob,
  type LienQueuePayment,
  type LienUnconditionalQueueRow,
} from '../lib/jobs/lienReleaseTracking'
import { zzTestJobIds } from '../lib/jobs/zzTestJobVisibility'

export type LienReleasesOwed = { count: number; total: number; jobIds: string[] }

/**
 * The read behind the nudge: the live releases, the payments on the bills they cover, then the owed jobs' names.
 * It throws when any of the three cannot be read, so a caller that draws a count can say the read failed. The
 * Console reads through it too.
 */
export async function loadLienReleasesOwed(hideZzTestJobs = false): Promise<{ owed: LienReleasesOwed; queue: LienUnconditionalQueueRow[] }> {
  const { data: releaseRows, error } = await supabase
    .from('job_lien_releases')
    .select('*')
    .is('voided_at', null)
    // The nudge is a job's money landing; a waiver kept on a bid (v2.5958) has no bills to clear.
    .not('job_id', 'is', null)
  if (error) throw error
  const releases = lienReleasesOnJobs(liveLienReleases((releaseRows ?? []) as JobLienReleaseRow[]))
  const invoiceIds = [...new Set(releases.flatMap((r) => r.invoice_ids ?? []))]
  let payments: LienQueuePayment[] = []
  if (invoiceIds.length > 0) {
    const { data: payRows, error: payError } = await supabase
      .from('jobs_ledger_payments')
      .select('id, invoice_id, amount, paid_on, payment_type, reference_number, created_at')
      .in('invoice_id', invoiceIds)
    if (payError) throw payError
    payments = (payRows ?? []) as LienQueuePayment[]
  }
  const todayYmd = todayYmdInAppTz()
  // The owed releases per job, worked out once (review on #5250); the ZZ test jobs leave the map before it is summed.
  const owedByJob = owedLienReleasesByJob(releases, appliedByInvoiceIdFromPayments(payments), { payments, todayYmd })
  const jobsById = new Map<string, LienQueueJob>()
  if (owedByJob.size > 0) {
    const { data: jobRows, error: jobError } = await supabase
      .from('jobs_ledger')
      .select('id, hcp_number, click_number, job_name, customer_name, job_address')
      .in('id', [...owedByJob.keys()])
    if (jobError) throw jobError
    for (const j of (jobRows ?? []) as LienQueueJob[]) jobsById.set(j.id, j)
  }
  // Only an owed job can count, so the owed jobs' names are enough to find the ZZ ones.
  const zzJobIds = hideZzTestJobs ? zzTestJobIds([...jobsById.values()]) : null
  const hasZz = zzJobIds != null && zzJobIds.size > 0
  const shownReleases = hasZz ? releases.filter((r) => !zzJobIds.has(r.job_id)) : releases
  const shownOwed = hasZz ? new Map([...owedByJob].filter(([jobId]) => !zzJobIds.has(jobId))) : owedByJob
  return { owed: summarizeLienUnconditionalOwed(shownOwed), queue: buildLienUnconditionalQueue(shownReleases, payments, jobsById, todayYmd) }
}

/**
 * Cleared payments behind conditional lien releases (v2.2582): counts the
 * conditional releases whose money has landed but whose unconditional
 * follow-up hasn't been issued — the Needs You card's "issue the release"
 * nudge. Three small queries (live releases, payments on the covered bill
 * lines, then the owed jobs' identity); null while loading, 0 on error so
 * the card stays quiet.
 *
 * Also returns the queue the card's action opens (v2.2751): one row per owed
 * release with the job and the payment that cleared it — built from the same
 * rows as the count, so the two can't disagree. `refetch` re-runs the load
 * after a release is issued from the queue.
 */
/**
 * `hideZzTestJobs` (punch list #61, PR 3): a release on a ZZ test job leaves the count, the dollars and the
 * queue, by the owed jobs' own names once they are read.
 */
export function useLienReleasesOwedNudge(enabled: boolean, hideZzTestJobs = false): {
  owed: LienReleasesOwed | null
  queue: LienUnconditionalQueueRow[]
  refetch: () => void
} {
  const [owed, setOwed] = useState<LienReleasesOwed | null>(null)
  const [queue, setQueue] = useState<LienUnconditionalQueueRow[]>([])
  const [loadKey, setLoadKey] = useState(0)

  const refetch = useCallback(() => setLoadKey((k) => k + 1), [])

  useEffect(() => {
    if (!enabled) {
      setOwed(null)
      setQueue([])
      return
    }
    let cancelled = false
    void (async () => {
      try {
        const next = await loadLienReleasesOwed(hideZzTestJobs)
        if (cancelled) return
        setOwed(next.owed)
        setQueue(next.queue)
      } catch {
        if (!cancelled) {
          setOwed({ count: 0, total: 0, jobIds: [] })
          setQueue([])
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [enabled, hideZzTestJobs, loadKey])

  return { owed, queue, refetch }
}
