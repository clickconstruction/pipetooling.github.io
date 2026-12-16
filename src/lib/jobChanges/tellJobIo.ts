/**
 * The call that tells a job's people of a change a press of ours just made (punch list #494, PR 3). It hands
 * `notify-job-change` the kind of change and the record's id, and the function reads the record and writes the words.
 * Best effort by design: the press is already kept, so a call that fails, is refused or takes too long answers null
 * and never throws. The client is handed in, so the tests run it over a canned one.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '../../types/database'
import { jobToldOf, type JobTold, type TellJobAsk } from './tellJob'

type Db = Pick<SupabaseClient<Database>, 'functions'>

/** How long a press waits for the tell before it goes on without the count. The tell itself still runs. */
export const TELL_JOB_WAIT_MS = 8000

export async function tellJobOfChange(db: Db, ask: TellJobAsk, waitMs: number = TELL_JOB_WAIT_MS): Promise<JobTold | null> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const call = db.functions.invoke('notify-job-change', { body: { kind: ask.kind, id: ask.id } }).then(({ data, error }) => (error ? null : jobToldOf(data)))
    const late = new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), waitMs)
    })
    return await Promise.race([call, late])
  } catch {
    return null
  } finally {
    if (timer) clearTimeout(timer)
  }
}
