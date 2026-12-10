import { useEffect, useState } from 'react'
import { jobLowIsStale } from '../lib/materials/runningLowDoor'
import { fetchJobLowCount } from '../lib/materials/runningLowDoorIo'

/** The counts read in this visit to the app, by job, so the card draws its part at once when it comes back. */
const read = new Map<string, { count: number; at: number }>()

/**
 * How many parts are running low on the job the Job Mode card names (punch list #503), for its *On this job now*
 * line. Read once when the card names the job, and again when the page comes back to the front with a count five
 * minutes old. `enabled` is the card's own gate: a site with no cage or box has nothing to run low, so nothing is
 * read. A read that fails keeps the last count and says nothing. Zero until a count is known.
 */
export function useJobRunningLowCount(jobId: string | null | undefined, enabled: boolean, fetchCount: (jobId: string) => Promise<number> = fetchJobLowCount): number {
  const id = enabled && jobId ? jobId : null
  const [, setTick] = useState(0)

  useEffect(() => {
    if (!id) return
    let live = true
    let reading = false
    const ask = () => {
      if (reading || !jobLowIsStale(read.get(id)?.at, Date.now())) return
      reading = true
      fetchCount(id)
        .then((count) => {
          read.set(id, { count, at: Date.now() })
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
  }, [id, fetchCount])

  return id ? (read.get(id)?.count ?? 0) : 0
}

/** A test starts from no count read. */
export function forgetJobRunningLowCounts(): void {
  read.clear()
}
