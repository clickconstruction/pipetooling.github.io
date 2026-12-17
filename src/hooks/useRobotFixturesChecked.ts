import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ReadState } from '../lib/bids/aiBoardReads'
import { recoveryFailureFromError } from '../lib/offlineRecoveryState'
import { supabase } from '../lib/supabase'
import { withSupabaseRetry } from '../utils/errorHandling'

/**
 * Which bids' robot fixtures she has finished checking (punch list #468, step 3): the board's robot line says
 * *Waits on you* until her check is done, and `robot_progress()` does not carry her check. One read for the
 * bids set Beside me on screen, and none at all when no bid is. A read she may not open yet answers no row
 * (the read rule of v2.9500), which reads as not checked.
 *
 * Fail-soft: a failed read leaves the map as it was, and the line keeps saying the fixtures wait on her. `read`
 * hands back the failure.
 */
export function useRobotFixturesChecked(bidIds: readonly string[], opts: { enabled: boolean }): { byBid: ReadonlyMap<string, string>; read: ReadState; reload: () => void } {
  const key = useMemo(() => [...bidIds].sort().join(','), [bidIds])
  // The answer is held with the ask it answers, so a new set of bids never reads the old one's rows.
  const [held, setHeld] = useState<{ key: string; byBid: ReadonlyMap<string, string> }>({ key: '', byBid: new Map() })
  const [read, setRead] = useState<ReadState>('reading')
  const [gen, setGen] = useState(0)
  const reload = useCallback(() => setGen((g) => g + 1), [])

  useEffect(() => {
    if (!opts.enabled || !key) return
    let alive = true
    void (async () => {
      try {
        const data = await withSupabaseRetry(
          () => supabase
            .from('bid_fixture_pulls')
            .select('bid_id, read_at, checked_at')
            .in('bid_id', key.split(','))
            .not('checked_at', 'is', null)
            .order('read_at', { ascending: false }),
          'load fixture check',
        )
        if (!alive) return
        const byBid = new Map<string, string>()
        // Newest read first: the first row a bid has is its newest checked read.
        for (const row of data ?? []) if (row.checked_at && !byBid.has(row.bid_id)) byBid.set(row.bid_id, row.checked_at)
        setHeld({ key, byBid })
        setRead('read')
      } catch (err) {
        if (alive) setRead(recoveryFailureFromError(err, 'The fixture checks did not load.'))
      }
    })()
    return () => {
      alive = false
    }
  }, [key, opts.enabled, gen])

  const byBid = useMemo(() => (opts.enabled && held.key === key ? held.byBid : new Map<string, string>()), [held, key, opts.enabled])
  return { byBid, read: opts.enabled && key ? read : 'read', reload }
}
