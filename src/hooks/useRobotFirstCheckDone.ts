import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

/**
 * Has she finished a check of a robot's fixtures before, on any bid (punch list #468, step 3)? The shut side
 * of a check carries three sentences that explain it until her first check is done. One small read, and only
 * where a shut check is on the screen.
 *
 * Null while the read is out, so the sentences never flash for a person who has checked before. Fail-soft:
 * a failed read answers false, and the sentences stay.
 */
export function useRobotFirstCheckDone(enabled: boolean, userId: string | null | undefined): boolean | null {
  const [held, setHeld] = useState<{ userId: string; done: boolean } | null>(null)

  useEffect(() => {
    if (!enabled || !userId) return
    let alive = true
    void (async () => {
      let done = false
      try {
        const { data, error } = await supabase.from('bid_fixture_pulls').select('id').eq('check_opened_by', userId).not('checked_at', 'is', null).limit(1)
        done = !error && (data ?? []).length > 0
      } catch {
        /* the sentences stay */
      }
      if (alive) setHeld({ userId, done })
    })()
    return () => {
      alive = false
    }
  }, [enabled, userId])

  return enabled && held && held.userId === userId ? held.done : null
}
