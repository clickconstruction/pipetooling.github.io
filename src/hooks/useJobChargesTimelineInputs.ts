import { useEffect, useState } from 'react'
import type { JobWithDetails } from '../types/jobWithDetails'
import { loadJobChargesTimelineInputs, type JobChargesTimelineInputsState } from '../lib/jobs/jobChargesTimelineInputsIo'

export type { JobChargesTimelineInputs, JobChargesTimelineJob } from '../lib/jobs/jobChargesTimelineReads'

/** The read bound to the app's client, and the state a screen holds while it runs. Both live in `src/lib/jobs/jobChargesTimelineInputsIo.ts`, so the kernels can name them without reading this hook (punch list #434). */
export { loadJobChargesTimelineInputs }
export type { JobChargesTimelineInputsState }

/**
 * One job's cost events, reports and payments — the inputs the Cost Timeline
 * charts and, since v2.3189, the Burn section reads. Extracted from
 * `JobChargesTimelineStandalone` so the Costs tab fetches once for both.
 * Only this job's data (no org-wide scans): materials snapshot, reports,
 * sub-labor sheets by job link, per-job team labor (gated — when
 * `includeTeamLabor` is false the wage-derived fetch never runs), mileage
 * settings; payments / revenue / materials come from the job row.
 */
export function useJobChargesTimelineInputs(job: JobWithDetails, includeTeamLabor: boolean, enabled = true): JobChargesTimelineInputsState {
  const [state, setState] = useState<JobChargesTimelineInputsState>({ kind: 'loading' })

  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    setState({ kind: 'loading' })
    void (async () => {
      try {
        const inputs = await loadJobChargesTimelineInputs(job, includeTeamLabor)
        if (!cancelled) setState({ kind: 'ready', inputs })
      } catch {
        if (!cancelled) setState({ kind: 'error' })
      }
    })()
    return () => {
      cancelled = true
    }
  }, [job.id, includeTeamLabor, enabled]) // eslint-disable-line react-hooks/exhaustive-deps

  return state
}
