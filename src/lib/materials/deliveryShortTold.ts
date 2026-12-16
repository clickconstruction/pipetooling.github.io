/**
 * The office told of a short load, on the phone's side (punch list #502, call 502-P4). After **Some is missing** is
 * kept, the sheet asks `notify-job-change` to tell the office, by the arrival's id. The function reads the row and
 * writes the words (`supabase/functions/_shared/deliveryShortTell.ts`). Best effort: the arrival is already kept, so
 * a call that fails, is refused or takes too long answers null and never throws. The office reads the load on
 * Materials, Deliveries and on its Needs you card either way.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '../../types/database'
import { jobToldOf, type JobTold } from '../jobChanges/tellJob'

type Db = Pick<SupabaseClient<Database>, 'functions'>

/** How long the sheet waits for the tell before it goes on without the count. The tell itself still runs. */
export const TELL_OFFICE_WAIT_MS = 8000

export async function tellOfficeOfShortLoad(db: Db, arrivalId: string, waitMs: number = TELL_OFFICE_WAIT_MS): Promise<JobTold | null> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const call = db.functions.invoke('notify-job-change', { body: { kind: 'delivery_short', id: arrivalId } }).then(({ data, error }) => (error ? null : jobToldOf(data)))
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

/**
 * The words the sheet adds under a short load's kept words. Empty when nobody was told now, which is also what a
 * failed call reads as.
 */
export function toldOfficeWords(told: JobTold | null | undefined): string {
  const n = told?.told ?? 0
  if (n <= 0) return ''
  return n === 1 ? 'Told 1 person in the office.' : `Told ${n} people in the office.`
}
