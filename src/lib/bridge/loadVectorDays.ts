import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '../../types/database'
import { withSupabaseRetry } from '../../utils/errorHandling'
import { endOfYmdInAppTzMs } from '../../utils/dateUtils'
import { fetchAllRowsChunkedIn } from '../supabasePaging'
import { buildEarnedRevenue, expectedHoursForJob } from './earnedRevenue'
import { loadEarnedJobs } from './loadBridgeData'
import { loadVectorSessions } from './loadBridgeVectors'
import { ratePerHourByJob, type VectorSession } from './vectors'
import { ymdAddDays } from './vectorDays'
import type { BridgeZzTestJobIds } from './zzTestJobs'

/**
 * Vectors by the day loader (v2.4217, punch list #69) — the sessions and the
 * job rates for one drawn period, which may reach past the Bridge's 8-week
 * window (a month, thirteen pay weeks, a year of months). People and wages
 * come from the Vectors inputs already on the page; this loads only what the
 * period adds:
 *
 * - every closed clock session in the period, with its approval state
 *   (`loadVectorSessions`, the Vectors loader's own read);
 * - the jobs those sessions touched, priced the way the Bridge prices them
 *   (`loadEarnedJobs` → contract ÷ expected hours), with lifetime hours
 *   matching each view's approval filter regardless of the selected period;
 * - the same jobs' rates AS THEY STOOD A WEEK AGO (v2.4220): lifetime hours
 *   through the cutoff and the % complete the job carried then (the last
 *   `job_pct_events` row at or before it — seed rows included, so a job whose
 *   % has never changed reads its current %). The kernel marks ↻ a day whose
 *   verdict differs between the two. The contract price and the status are
 *   read as they stand today — a price change or a finish inside the week
 *   is not replayed.
 *
 * A session clocked on a ZZ test job is left out for everyone but a dev who
 * shows them (v2.6813, `zzTestJobIds`, null keeps them), so the job is never
 * priced and no day on it is drawn.
 */

export const VECTOR_REPRICE_LOOKBACK_DAYS = 7

export type VectorDaysInputs = {
  start: string
  end: string
  sessions: VectorSession[]
  /** Recorded rates spread the same earned amount over all eligible closed hours. */
  ratePerHourByJob: Map<string, number>
  approvedRatePerHourByJob?: Map<string, number>
  priorApprovedRatePerHourByJob?: Map<string, number>
  assumedHalfJobs: Set<string>
  jobLabels: Map<string, string>
  /** The rates a week ago, for the ↻ mark. */
  priorRatePerHourByJob: Map<string, number>
}

type PctRow = { job_id: string; pct: number | null; changed_at: string }

export async function loadVectorDaysInputs(db: SupabaseClient<Database>, args: { start: string; end: string; todayYmd: string; officeJobLedgerId: string | null; zzTestJobIds: BridgeZzTestJobIds }): Promise<VectorDaysInputs> {
  const cutoffYmd = ymdAddDays(args.todayYmd, -VECTOR_REPRICE_LOOKBACK_DAYS)
  const cutoffEndIso = new Date(endOfYmdInAppTzMs(cutoffYmd)).toISOString()
  const sessions = await loadVectorSessions(db, args.start, args.end, args.officeJobLedgerId, args.zzTestJobIds)
  const jobIds = [...new Set(sessions.map((s) => (s.officeJob || s.onBid ? null : s.jobId)).filter((v): v is string => !!v))]
  const [{ jobs, earnedJobs, lifetimeHoursAsOf, pendingHours, pendingHoursAsOf }, pctRows] = await Promise.all([
    loadEarnedJobs(db, jobIds, { asOfYmd: cutoffYmd, includePending: true }),
    fetchAllRowsChunkedIn(
      jobIds,
      async (chunk, from, to) => ({
        data: (await withSupabaseRetry(
          async () => db.from('job_pct_events').select('job_id, pct, changed_at').in('job_id', chunk).lte('changed_at', cutoffEndIso).order('changed_at', { ascending: false }).range(from, to),
          'vector days pct history',
        )) as PctRow[] | null,
        error: null,
      }),
      'vector days pct history',
      { chunkSize: 200 },
    ),
  ])
  // Include pending hours outside the selected period too. Changing the zoom or approving a
  // closed shift must not change what the same recorded hour earned.
  const recordedJobs = earnedJobs.map((j) => ({ ...j, lifetimeHours: j.lifetimeHours + (pendingHours.get(j.id) ?? 0) }))
  const earned = buildEarnedRevenue({ jobs: recordedJobs, sessions: [] })
  const approved = buildEarnedRevenue({ jobs: earnedJobs, sessions: [] })

  // The % each job carried at the cutoff: the newest event at or before it.
  const priorPctByJob = new Map<string, number | null>()
  for (const r of pctRows) if (!priorPctByJob.has(r.job_id)) priorPctByJob.set(r.job_id, r.pct == null ? null : Number(r.pct))
  const priorExpected = new Map<string, number>()
  const priorApproved = new Map<string, number>()
  for (const j of earnedJobs) {
    const life = lifetimeHoursAsOf.get(j.id) ?? 0
    const pct = priorPctByJob.has(j.id) ? priorPctByJob.get(j.id) ?? null : j.pctComplete
    priorApproved.set(j.id, expectedHoursForJob({ ...j, pctComplete: pct, lifetimeHours: life }).hours)
    priorExpected.set(j.id, expectedHoursForJob({ ...j, pctComplete: pct, lifetimeHours: life + (pendingHoursAsOf.get(j.id) ?? 0) }).hours)
  }

  return {
    start: args.start,
    end: args.end,
    sessions,
    ratePerHourByJob: ratePerHourByJob(jobs, earned.expectedHoursByJob),
    approvedRatePerHourByJob: ratePerHourByJob(jobs, approved.expectedHoursByJob),
    priorApprovedRatePerHourByJob: ratePerHourByJob(jobs, priorApproved),
    assumedHalfJobs: new Set(earned.assumedHalfJobs),
    jobLabels: new Map(jobs.map((j) => [j.id, j.label])),
    priorRatePerHourByJob: ratePerHourByJob(jobs, priorExpected),
  }
}
