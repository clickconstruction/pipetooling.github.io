import { useEffect, useState } from 'react'
import { crewHoldsAreStale, type CrewJobHold } from '../lib/gc/crewJobHolds'

/** The holds read in this visit to the app, by job, so the card draws them at once when it comes back. */
const read = new Map<string, { holds: CrewJobHold[]; at: number }>()
const NONE: CrewJobHold[] = []

const fetchHolds = async (jobId: string): Promise<CrewJobHold[]> => (await import('../lib/gc/crewJobHoldsIo')).fetchCrewJobHolds(jobId)

/**
 * The work an unsigned change order holds on the job the Job Mode card names (punch list #507, PR 3b), for its *On
 * this job now* line. Read once when the card names the job, and again when the page comes back to the front with a
 * read five minutes old. A read that fails keeps the last answer and says nothing, so a job with no GC trade, or a
 * database that does not know the function yet, reads as no hold. The read loads on demand.
 */
export function useCrewJobHolds(jobId: string | null | undefined, fetchFor: (jobId: string) => Promise<CrewJobHold[]> = fetchHolds): CrewJobHold[] {
  const id = jobId || null
  const [, setTick] = useState(0)

  useEffect(() => {
    if (!id) return
    let live = true
    let reading = false
    const ask = () => {
      if (reading || !crewHoldsAreStale(read.get(id)?.at, Date.now())) return
      reading = true
      fetchFor(id)
        .then((holds) => {
          read.set(id, { holds, at: Date.now() })
          if (live) setTick((t) => t + 1)
        })
        .catch(() => {})
        .finally(() => {
          reading = false
        })
    }
    ask()
    const onFront = () => {
      if (document.visibilityState === 'visible') ask()
    }
    document.addEventListener('visibilitychange', onFront)
    return () => {
      live = false
      document.removeEventListener('visibilitychange', onFront)
    }
  }, [id, fetchFor])

  return id ? (read.get(id)?.holds ?? NONE) : NONE
}

/** A test starts from no holds read. */
export function forgetCrewJobHolds(): void {
  read.clear()
}
