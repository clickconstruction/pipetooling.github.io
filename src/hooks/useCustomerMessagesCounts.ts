import { useCallback, useEffect, useState } from 'react'

import type { CustomerMessagesCounts } from '../lib/followUp/customerCounts'
import { todayYmdInAppTz } from '../utils/dateUtils'
import { useTakenDown } from './useTakenDown'

/**
 * Residential build, R8 · 14: the Customers line's counts for the Dashboard's Needs you, beside `useGcFollowUpNeeds`
 * and built the same way. The Follow up kernels and reads load on demand, only when the line is on, so the Dashboard's
 * own chunk does not grow. Null while off, loading, or when no customer waits on us. Refetches on window focus like the
 * neighbouring nudges. `textsElsewhere` is Quickfill's (v2.5823): its Texts station holds the texts, so the line there
 * leaves out a customer whose waiting line is a text. A read that lands after the page is gone sets nothing (finding 644).
 */
export function useCustomerMessagesCounts(enabled: boolean, textsElsewhere: boolean = false): CustomerMessagesCounts | null {
  const [counts, setCounts] = useState<CustomerMessagesCounts | null>(null)
  const takenDown = useTakenDown()
  const load = useCallback(async () => {
    if (!enabled) {
      setCounts(null)
      return
    }
    try {
      const { loadCustomerMessagesCounts } = await import('../lib/followUp/customerCountsIo')
      if (takenDown()) return
      const read = await loadCustomerMessagesCounts(todayYmdInAppTz(), undefined, undefined, { textsElsewhere })
      if (takenDown()) return
      setCounts(read)
    } catch {
      if (takenDown()) return
      setCounts(null)
    }
  }, [enabled, textsElsewhere, takenDown])
  useEffect(() => {
    void load()
  }, [load])
  useEffect(() => {
    const onFocus = () => void load()
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [load])
  return counts
}
