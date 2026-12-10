/**
 * GC mode, punch list #507, PR 3b: the Job Mode card's read of what an unsigned change order holds on the job.
 * One call to `gc_crew_job_holds`. Nothing here decides anything: `crewJobHolds.ts` does.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../supabase'
import { checkSupabaseError } from '../../utils/errorHandling'
import { crewJobHoldsFromRows, type CrewJobHold } from './crewJobHolds'

// Untyped until the types regenerate after 20261210131700's push: the typed client refuses a name it does not know.
const db = supabase as unknown as SupabaseClient

export async function fetchCrewJobHolds(jobId: string): Promise<CrewJobHold[]> {
  const result = await db.rpc('gc_crew_job_holds', { p_job_ids: [jobId] })
  checkSupabaseError(result, 'load the work on hold on this job')
  return crewJobHoldsFromRows(result.data, jobId)
}
