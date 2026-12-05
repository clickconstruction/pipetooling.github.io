import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '../types/database'
import { isAuthLockStolenError } from '../utils/errorHandling'

/**
 * Same four queries as Dashboard Phase 1 boot (keep in sync with Dashboard.tsx).
 */
export function fetchDashboardPhase1(
  supabase: SupabaseClient<Database>,
  authUserId: string,
  todayYmd: string,
) {
  return Promise.all([
    supabase.from('users').select('name').eq('id', authUserId).single(),
    supabase.from('users').select('name'),
    supabase
      .from('step_subscriptions')
      .select('step_id, notify_when_started, notify_when_complete, notify_when_reopened')
      .eq('user_id', authUserId)
      .or('notify_when_started.eq.true,notify_when_complete.eq.true,notify_when_reopened.eq.true'),
    supabase
      .from('checklist_instances')
      .select(
        'id, checklist_item_id, scheduled_date, completed_at, percent_complete, notes, completed_by_user_id, created_at, reviewed_at, checklist_items(title, links, created_at, repeat_type, notify_on_complete_user_id, notify_creator_on_complete, created_by_user_id, roadmap_group_task_id, asks_for_photo, checklist_tech_tree_group_tasks(asks_for_photo)), checklist_instance_assignees!inner(user_id)',
      )
      .eq('checklist_instance_assignees.user_id', authUserId)
      .eq('scheduled_date', todayYmd)
      .order('created_at', { ascending: true }),
  ] as const)
}

/** The waits before the second and the third try of a boot read whose sign-in lock was stolen. */
export const BOOT_LOCK_WAITS_MS: readonly number[] = [400, 1200]

const waitMs = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

/** True when one of a boot read's answers failed because its sign-in lock was stolen: that request was never sent. */
export function bootReadLockStolen(results: ReadonlyArray<{ error: unknown }>): boolean {
  return results.some((r) => isAuthLockStolenError(r.error))
}

/**
 * Sends a boot read again when its sign-in lock was stolen (finding 950). The Dashboard opened in a new tab,
 * beside other tabs, drew *AbortError: Lock was stolen by another request*: a request that never left the phone.
 * It is safe to send again, so the read waits a moment and reads once more, three tries in all. Any other
 * failure comes back at once, as it was. When the tries run out the last answer comes back, the lock's error in it.
 */
export async function readPastStolenLock<T extends ReadonlyArray<{ error: unknown }>>(
  read: () => PromiseLike<T>,
  waits: readonly number[] = BOOT_LOCK_WAITS_MS,
  wait: (ms: number) => Promise<void> = waitMs,
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const last = attempt >= waits.length
    try {
      const results = await read()
      if (last || !bootReadLockStolen(results)) return results
    } catch (e) {
      if (last || !isAuthLockStolenError(e)) throw e
    }
    await wait(waits[attempt] ?? 0)
  }
}
