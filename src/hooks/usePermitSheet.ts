import { useEffect, useSyncExternalStore } from 'react'
import { ensurePermitSheet, getPermitSheet, subscribePermitSheet, type PermitSheetSnapshot } from '../lib/research/permitSheetStore'

/**
 * The sheet of what we want as it stands (punch list #464, step 2), read once for the person and shared
 * by every screen that reads it. Today's rules until the read answers. `userId` null reads nothing.
 */
export function usePermitSheet(userId: string | null): PermitSheetSnapshot {
  const snapshot = useSyncExternalStore(subscribePermitSheet, getPermitSheet, getPermitSheet)
  useEffect(() => {
    if (userId) void ensurePermitSheet(userId)
  }, [userId])
  return snapshot
}
