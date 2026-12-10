import { useEffect, useState } from 'react'
import { loadsToCall, type LoadsToCall } from '../lib/needsYou/loadsToCall'
import { loadsToCallIo, type LoadsToCallIo } from '../lib/needsYou/loadsToCallIo'
import { todayYmdInAppTz } from '../utils/dateUtils'

/**
 * The loads that need a call, for the Needs you card (punch list #502). Null until read, and null when the read
 * fails: the card then says nothing of loads, and Materials → Deliveries still shows them with its own Retry.
 */
export function useLoadsToCall(enabled: boolean, io: LoadsToCallIo = loadsToCallIo, today: string = todayYmdInAppTz()): { toCall: LoadsToCall | null } {
  const [toCall, setToCall] = useState<LoadsToCall | null>(null)
  useEffect(() => {
    if (!enabled) {
      setToCall(null)
      return
    }
    let cancelled = false
    void (async () => {
      try {
        const found = (await io.anyDue(today)) ? loadsToCall(await io.loads(today), today) : { rows: [], holding: 0 }
        if (!cancelled) setToCall(found)
      } catch {
        if (!cancelled) setToCall(null)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [enabled, io, today])
  return { toCall }
}
