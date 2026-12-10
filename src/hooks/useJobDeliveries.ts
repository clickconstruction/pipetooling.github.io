import { useCallback, useEffect, useRef, useState } from 'react'
import { jobLoadsAreStale, type JobLoad } from '../lib/materials/deliveryArrival'

/** The loads read in this visit to the app, by job, so the card draws its part at once when it comes back. */
const read = new Map<string, { loads: JobLoad[]; at: number }>()
const NONE: JobLoad[] = []

const fetchLoads = async (jobId: string): Promise<JobLoad[]> => (await import('../lib/materials/deliveryArrivalIo')).fetchJobLoads(jobId)

/**
 * The loads due today or overdue and not in on the job the Job Mode card names (punch list #502, PR 3b), for its
 * *On this job now* line and the arrival sheet. Read once when the card names the job, and again when the page comes
 * back to the front with a read five minutes old. A read that fails keeps the last answer and says nothing, so a job
 * with no delivery reads as none. `reload` reads again at once, after a press. The read loads on demand.
 */
export function useJobDeliveries(jobId: string | null | undefined, fetchFor: (jobId: string) => Promise<JobLoad[]> = fetchLoads): { loads: JobLoad[]; reload: () => void } {
  const id = jobId || null
  const [, setTick] = useState(0)
  const [asked, setAsked] = useState(0)
  const answered = useRef(0)

  useEffect(() => {
    if (!id) return
    let live = true
    let reading = false
    const ask = (force: boolean) => {
      if (reading || (!force && !jobLoadsAreStale(read.get(id)?.at, Date.now()))) return
      reading = true
      fetchFor(id)
        .then((loads) => {
          read.set(id, { loads, at: Date.now() })
          if (live) setTick((t) => t + 1)
        })
        .catch(() => {})
        .finally(() => {
          reading = false
        })
    }
    // A reload asked since the last read is read at once, whatever the last read's age.
    const force = asked !== answered.current
    answered.current = asked
    ask(force)
    const onFront = () => {
      if (document.visibilityState === 'visible') ask(false)
    }
    document.addEventListener('visibilitychange', onFront)
    return () => {
      live = false
      document.removeEventListener('visibilitychange', onFront)
    }
  }, [id, fetchFor, asked])

  const reload = useCallback(() => setAsked((n) => n + 1), [])
  return { loads: id ? (read.get(id)?.loads ?? NONE) : NONE, reload }
}

/** A test starts from no loads read. */
export function forgetJobDeliveries(): void {
  read.clear()
}
