import { useCallback, useEffect, useState } from 'react'

import type { GcNeedsYou } from '../lib/gc/needsYou'
import { useTakenDown } from './useTakenDown'

/**
 * GC mode: Follow up's count for the Dashboard's Needs you (Helper 6, after door 2): the people waiting on us, once a
 * person, the number Follow up's pill says (`follow_up_count`, v2.5289). The read loads on demand, only when the line is
 * on, so the Dashboard's own chunk does not grow. Null while off, loading, or when nobody waits on us. Refetches on window
 * focus like the neighbouring nudges. A read that lands after the page is gone sets nothing (finding 644).
 */
export function useGcFollowUpNeeds(enabled: boolean): GcNeedsYou | null {
  const [needs, setNeeds] = useState<GcNeedsYou | null>(null)
  const takenDown = useTakenDown()
  const load = useCallback(async () => {
    if (!enabled) {
      setNeeds(null)
      return
    }
    try {
      const { loadGcFollowUpNeeds } = await import('../lib/gc/followUpNeedsIo')
      if (takenDown()) return
      const read = await loadGcFollowUpNeeds()
      if (takenDown()) return
      setNeeds(read)
    } catch {
      if (takenDown()) return
      setNeeds(null)
    }
  }, [enabled, takenDown])
  useEffect(() => {
    void load()
  }, [load])
  useEffect(() => {
    const onFocus = () => void load()
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [load])
  return needs
}
