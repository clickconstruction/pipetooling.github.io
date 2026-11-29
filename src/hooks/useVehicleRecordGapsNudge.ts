import { useCallback, useEffect, useState } from 'react'
import type { VehicleRecordGap } from '../lib/vehicleRecordGaps'
import { loadVehicleRecordGaps, type VehicleRecordsClient } from '../lib/vehicleRecordGapsIo'

/**
 * Needs You → Vehicles (v2.4700): the active vehicles with no insurance, registration or service
 * on file (`vehicleRecordGaps`). Reads as the viewer: dev, assistant and controller pass the
 * vehicle tables' "Pay access users" policies. Holds and insurance periods are read only where
 * they reach today; service only for the active vehicles, paged past PostgREST's 1,000-row cap.
 * Null while loading, disabled, failed or empty (no card). Refetches on window focus.
 */
export function useVehicleRecordGapsNudge(enabled: boolean): { gaps: VehicleRecordGap[] | null; reload: () => void } {
  const [gaps, setGaps] = useState<VehicleRecordGap[] | null>(null)
  const load = useCallback(async () => {
    if (!enabled) {
      setGaps(null)
      return
    }
    try {
      setGaps(await loadVehicleRecordGaps())
    } catch {
      setGaps(null)
    }
  }, [enabled])
  useEffect(() => {
    void load()
  }, [load])
  useEffect(() => {
    const onFocus = () => void load()
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [load])
  return { gaps, reload: () => void load() }
}

/** The reads behind the line, and the one method they need. Both live in `src/lib/vehicleRecordGapsIo.ts`, so the fill-in deck can run them without reading this hook (punch list #434). */
export { loadVehicleRecordGaps }
export type { VehicleRecordsClient }

