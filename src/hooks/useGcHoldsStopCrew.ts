import { useCallback, useEffect, useState } from 'react'

import type { GcHoldsStopCrew } from '../lib/needsYou/gcHoldsStopCrew'
import { todayYmdInAppTz } from '../utils/dateUtils'
import { useTakenDown } from './useTakenDown'

/**
 * GC mode, punch list #507, decision 7: the unsigned change orders about to stop a crew, for the Dashboard's Needs
 * you. The read loads on demand, only when the line is on, so the Dashboard's own chunk does not grow. Null while off,
 * loading, or when the read failed: a line that cannot be read says nothing. Refetches on window focus like the
 * neighbouring nudges. A read that lands after the page is gone sets nothing.
 */
export function useGcHoldsStopCrew(enabled: boolean): GcHoldsStopCrew | null {
  const [read, setRead] = useState<GcHoldsStopCrew | null>(null)
  const takenDown = useTakenDown()
  const load = useCallback(async () => {
    if (!enabled) {
      setRead(null)
      return
    }
    try {
      const { loadGcHoldsStopCrew } = await import('../lib/gc/holdsStopCrewIo')
      if (takenDown()) return
      const next = await loadGcHoldsStopCrew(todayYmdInAppTz())
      if (takenDown()) return
      setRead(next)
    } catch {
      if (takenDown()) return
      setRead(null)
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
  return read
}
