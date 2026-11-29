import { supabase } from '../supabase'
import { formatErrorMessage } from '../../utils/errorHandling'
import type { KeptPlanRow } from './keptPlans'
import { KEPT_PLANS_STALE_CAP, KEPT_PLANS_WAITING_CAP, keptPlansNotListed, keptPlansStaleSinceIso } from './keptPlansRead'

/**
 * The read of the plans kept for a yes (`dev_seat_kept_plans`, punch list #315, upgrade 3a). The table is a dev's
 * alone by its RLS. The list reads the words and never the arguments: `args` and `reply` hold the plan itself and are
 * not selected here. Waiting and stale rows only, since those are what the list shows.
 *
 * Two reads, so a stale plan can never push a waiting one off the list (`keptPlansRead.ts`): every waiting plan,
 * oldest first, with the table's own count, and the stale plans of the last days, newest first. `notListed` is how
 * many waiting plans the first read left behind, which the list says in a line.
 *
 * Fail-soft: a read that fails names its reason and the list is simply not drawn. The table is not in the generated
 * types until the types PR after its migration, so the client is read untyped here.
 */
const db = supabase as unknown as import('@supabase/supabase-js').SupabaseClient

const COLUMNS = 'id, person_id, verb, words, author_label, session_label, kept_at, state, decided_label, decided_at, decided_why'

type Res<T> = { data: T | null; error: { message: string } | null; count?: number | null }

export type KeptPlansRead = { rows: KeptPlanRow[]; heldWhy: string | null; notListed: number }

export async function loadKeptPlans(nowMs: number = Date.now()): Promise<KeptPlansRead> {
  try {
    const [waiting, stale] = (await Promise.all([
      db.from('dev_seat_kept_plans').select(COLUMNS, { count: 'exact' }).eq('state', 'waiting').order('kept_at', { ascending: true }).limit(KEPT_PLANS_WAITING_CAP),
      db.from('dev_seat_kept_plans').select(COLUMNS).eq('state', 'stale').gte('decided_at', keptPlansStaleSinceIso(nowMs)).order('decided_at', { ascending: false }).limit(KEPT_PLANS_STALE_CAP),
    ])) as unknown as [Res<KeptPlanRow[]>, Res<KeptPlanRow[]>]
    const failed = waiting.error ?? stale.error
    if (failed) return { rows: [], heldWhy: formatErrorMessage(failed), notListed: 0 }
    const waitingRows = waiting.data ?? []
    return { rows: [...waitingRows, ...(stale.data ?? [])], heldWhy: null, notListed: keptPlansNotListed(waitingRows.length, waiting.count) }
  } catch (e) {
    return { rows: [], heldWhy: formatErrorMessage(e), notListed: 0 }
  }
}
