import { supabase } from '../supabase'
import { readJobChargesTimelineInputs, type JobChargesTimelineInputs, type JobChargesTimelineJob } from './jobChargesTimelineReads'

/**
 * One job's cost events read with the app's own client, the state a screen holds while that read runs, and how many jobs load at once.
 * Their home is here, under `src/lib`, so the lowest layer can name them without reading the hook
 * (punch list #434: a lower layer reads nothing from one above it, `npm run check:layers`).
 * `src/hooks/useJobChargesTimelineInputs.ts` and `src/hooks/useBidVsActualBurnInputs.ts` export them again.
 */

export type JobChargesTimelineInputsState =
  | { kind: 'loading' }
  | { kind: 'error' }
  | { kind: 'ready'; inputs: JobChargesTimelineInputs }

/**
 * One job's cost events, reports and payments (the hook's body, lifted out in v2.5046 so Bids → Bid
 * Costs → Bid vs actual loads each linked job exactly as its Costs tab does). Throws on a failed read. The reads
 * live in `lib/jobs/jobChargesTimelineReads.ts` with the client passed in (punch list #360, PR 4); this binds the app's.
 */
export function loadJobChargesTimelineInputs(job: JobChargesTimelineJob, includeTeamLabor: boolean): Promise<JobChargesTimelineInputs> {
  return readJobChargesTimelineInputs(supabase, job, includeTeamLabor)
}

/** How many linked jobs load at once: each is the Costs tab's own few reads. */
export const BID_VS_ACTUAL_BURN_CONCURRENCY = 4
