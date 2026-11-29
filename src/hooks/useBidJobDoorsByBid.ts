import { useEffect, useMemo, useState } from 'react'
import type { BidJobDoor } from '../lib/bids/bidBoardJobDoors'
import { loadBidBoardJobDoors } from '../lib/bids/bidBoardJobDoorsIo'

/**
 * The job each bid on the Bid Board became (punch list #306, PR 6), for the J camera and the J folder. Null while it
 * reads and when the read fails: the board then draws the J slots empty, as for a bid with no job. `gen` reads again,
 * after a job is linked to a bid from the board.
 */
export function useBidJobDoorsByBid(bidIds: ReadonlyArray<string>, enabled: boolean, gen = 0): ReadonlyMap<string, BidJobDoor> | null {
  const key = useMemo(() => (enabled ? [...bidIds].sort().join(',') : ''), [bidIds, enabled])
  const [map, setMap] = useState<ReadonlyMap<string, BidJobDoor> | null>(null)

  useEffect(() => {
    if (!key) {
      setMap(null)
      return
    }
    let cancelled = false
    loadBidBoardJobDoors(key.split(',')).then(
      (doors) => {
        if (!cancelled) setMap(doors)
      },
      () => {
        /* the pair is a courtesy: the bid's own icons still stand */
        if (!cancelled) setMap(null)
      },
    )
    return () => {
      cancelled = true
    }
  }, [key, gen])

  return map
}
