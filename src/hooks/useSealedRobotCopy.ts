import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { isSealedCopy, mayBeRobotCopy } from '../lib/bids/robotCopySeal'

/**
 * Whether the open bid is a robot's copy the server holds closed to this reader (punch list #468, call 10).
 * One read of `sealed_robot_copy_ids()`, and only for a bid that may be a copy. The line it feeds explains
 * tabs the seal already emptied, so a read that fails says nothing: the tabs then draw as they did before.
 */
export function useSealedRobotCopy(bid: { id: string; twin_source_bid_id?: string | null; project_name?: string | null } | null): boolean {
  const bidId = bid?.id ?? null
  const ask = mayBeRobotCopy(bid)
  const [sealedId, setSealedId] = useState<string | null>(null)

  useEffect(() => {
    if (!bidId || !ask) return
    let cancelled = false
    void supabase.rpc('sealed_robot_copy_ids').then(
      ({ data, error }) => {
        if (cancelled) return
        setSealedId(!error && isSealedCopy(bidId, data) ? bidId : null)
      },
      () => {
        if (!cancelled) setSealedId(null)
      },
    )
    return () => {
      cancelled = true
    }
  }, [bidId, ask])

  return !!bidId && ask && sealedId === bidId
}
