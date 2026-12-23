/**
 * What the after-send lock needs for one bid (v2.9864): its send rows and when each version was
 * made (`pricingLockFor` in `lib/bids/pricingLock.ts`). `sends` is null until the read lands and
 * after a read that failed, and the lock stays bid-wide on null, so a version is never opened
 * on a guess. Reads again when a send is written, a version is made, or another version opens.
 */
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { withSupabaseRetry } from '../utils/errorHandling'
import type { LockVersion } from '../lib/bids/pricingLock'
import type { VersionSendRow } from '../lib/bids/versionSends'

type Loaded = { bidId: string; sends: VersionSendRow[]; versions: LockVersion[] }

const NO_VERSIONS: LockVersion[] = []

export function useBidVersionSends(
  bidId: string | null | undefined,
  /** The open version: a change reads again, since a version made a moment ago is not in the last read. */
  versionId: string | null | undefined,
  /** False skips the read. A bid that was never sent is open without it. */
  enabled: boolean,
): { sends: VersionSendRow[] | null; versions: LockVersion[] } {
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [tick, setTick] = useState(0)
  useEffect(() => {
    if (!bidId || !enabled) return
    let cancelled = false
    void (async () => {
      try {
        const [sends, versions] = await Promise.all([
          withSupabaseRetry(async () => supabase.from('bid_version_sends').select('bid_version_id, sent_on, value, is_alternate, created_at').eq('bid_id', bidId), 'sends for the pricing lock'),
          withSupabaseRetry(async () => supabase.from('bid_versions').select('id, name, created_at, source_bid_version_id').eq('bid_id', bidId), 'versions for the pricing lock'),
        ])
        if (!cancelled) setLoaded({ bidId, sends: (sends ?? []) as VersionSendRow[], versions: (versions ?? []) as LockVersion[] })
      } catch {
        // The lock stays bid-wide when the sends cannot be read.
        if (!cancelled) setLoaded(null)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [bidId, versionId, enabled, tick])
  useEffect(() => {
    const bump = () => setTick((t) => t + 1)
    window.addEventListener('bid-version-sends-changed', bump)
    window.addEventListener('bid-version-picker-reload', bump)
    return () => {
      window.removeEventListener('bid-version-sends-changed', bump)
      window.removeEventListener('bid-version-picker-reload', bump)
    }
  }, [])
  const fresh = enabled && loaded && loaded.bidId === bidId ? loaded : null
  return { sends: fresh?.sends ?? null, versions: fresh?.versions ?? NO_VERSIONS }
}
