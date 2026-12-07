/**
 * A box's own address that names a box not among the chosen job's (finding 991, v2.9450): asks the database once what
 * the reader may be told of it. `containerId` is null while there is nothing to ask. A failed ask answers null, and
 * the screen then reads as it did before the question existed.
 */
import { useEffect, useState } from 'react'
import type { BoxReach } from '../lib/materials/boxReach'
import { fetchBoxReach } from '../lib/materials/boxReachIo'

const IDLE = { asking: false, reach: null } as const
const ASKING = { asking: true, reach: null } as const

export function useBoxReach(containerId: string | null, read: (containerId: string) => Promise<BoxReach | null> = fetchBoxReach): { asking: boolean; reach: BoxReach | null } {
  const [answer, setAnswer] = useState<{ forId: string; reach: BoxReach | null } | null>(null)
  useEffect(() => {
    if (!containerId) return
    let live = true
    read(containerId).then(
      (reach) => { if (live) setAnswer({ forId: containerId, reach }) },
      () => { if (live) setAnswer({ forId: containerId, reach: null }) },
    )
    return () => { live = false }
  }, [containerId, read])
  if (!containerId) return IDLE
  return answer && answer.forId === containerId ? { asking: false, reach: answer.reach } : ASKING
}
