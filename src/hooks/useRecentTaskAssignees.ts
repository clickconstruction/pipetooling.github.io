import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { recentAssigneeIds } from '../lib/tasks/newTaskWindow'
import { withSupabaseRetry } from '../utils/errorHandling'

/**
 * The people a giver gave tasks to last, newest first, for the faces of a task window (punch list #331).
 * Read from the giver's last thirty tasks while `enabled`; empty until it lands and for nobody signed in.
 *
 * A read that fails is not an answer (finding 542). Until then a failed read of the tasks came back as no rows, which
 * the hook took for a giver with no tasks, and it wrote an empty list over the faces it had: on a phone, the open
 * right after a send showed *Me* and the person just picked, with the teammates gone, and the next open had them back.
 * Both reads go through the retry now, and one that still fails leaves the faces as they were. A send still moves
 * its person to the front of the row: that order is the newest task first, by design.
 */
export function useRecentTaskAssignees(meId: string | null, enabled: boolean): string[] {
  const [ids, setIds] = useState<string[]>([])
  useEffect(() => {
    if (!enabled) return
    if (!meId) {
      setIds([])
      return
    }
    let cancelled = false
    void (async () => {
      try {
        const items = await withSupabaseRetry(
          () => supabase.from('checklist_items').select('id').eq('created_by_user_id', meId).order('created_at', { ascending: false }).limit(30),
          'load recent task list',
        )
        const itemIds = ((items ?? []) as Array<{ id: string }>).map((r) => r.id)
        if (itemIds.length === 0) {
          // The read answered, and the giver has given no task yet.
          if (!cancelled) setIds([])
          return
        }
        const assignees = await withSupabaseRetry(
          () => supabase.from('checklist_item_assignees').select('checklist_item_id, user_id').in('checklist_item_id', itemIds),
          'load recent task people',
        )
        if (!cancelled) setIds(recentAssigneeIds(itemIds, (assignees ?? []) as Array<{ checklist_item_id: string; user_id: string }>, meId))
      } catch {
        // The faces keep what they had. The next open reads again.
      }
    })()
    return () => {
      cancelled = true
    }
  }, [meId, enabled])
  return ids
}
