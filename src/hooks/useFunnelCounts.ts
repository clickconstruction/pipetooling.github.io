import { useSyncExternalStore } from 'react'
import { getFunnelCounts, subscribeFunnelCounts, type FunnelCountsSnapshot } from '../lib/prospects/funnelCountsStore'

/** The Prospects funnels' counts as they stand in the page's store (punch list #450). */
export function useFunnelCounts(): FunnelCountsSnapshot {
  return useSyncExternalStore(subscribeFunnelCounts, getFunnelCounts, getFunnelCounts)
}
