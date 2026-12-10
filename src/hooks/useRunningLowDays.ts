import { useCallback, useEffect, useState } from 'react'
import { LOW_UNDER_DAYS } from '../lib/materials/runningLow'
import { fetchRunningLowDays, saveRunningLowDays } from '../lib/materials/runningLowSettingIo'

/**
 * The one Settings number behind Running low (punch list #503, PR 2a): under how many days left a part is low. It
 * reads seven until the read answers, and seven when the read fails, so the list is never held back by it. `keep`
 * writes the number and throws a refusal to the field that asked.
 */
export function useRunningLowDays(): { days: number; keep: (days: number) => Promise<void> } {
  const [days, setDays] = useState<number>(LOW_UNDER_DAYS)
  useEffect(() => {
    let live = true
    fetchRunningLowDays()
      .then((n) => {
        if (live) setDays(n)
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [])
  const keep = useCallback(async (next: number) => {
    setDays(await saveRunningLowDays(next))
  }, [])
  return { days, keep }
}
