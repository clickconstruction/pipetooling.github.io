import { useEffect, useRef, useState } from 'react'
import { HELD_CHECK_WORDS, type HeldCheckFacts } from '../lib/jobs/heldCheck'
import { heldChecksChanged, onHeldChecksChanged, readHeldCheckFactsShared, type HeldCheckReader } from '../lib/jobs/heldChecksShared'
import { formatErrorMessage } from '../utils/errorHandling'

/**
 * The held checks as one door reads them (punch list #437, piece 3): the facts, or why they could not be read.
 * Every door on a page shares one read (`heldChecksShared.ts`) and reads again when any of them changes a hold.
 * `enabled: false` reads nothing and answers nothing.
 */
export function useHeldCheckFacts(todayYmd: string, enabled: boolean, read?: HeldCheckReader): { facts: HeldCheckFacts | null; failure: string | null; retry: () => void } {
  const [facts, setFacts] = useState<HeldCheckFacts | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  const readRef = useRef(read)
  readRef.current = read

  useEffect(() => onHeldChecksChanged(() => setTick((n) => n + 1)), [])

  useEffect(() => {
    if (!enabled) return
    let live = true
    readHeldCheckFactsShared(todayYmd, readRef.current)
      .then((f) => {
        if (!live) return
        setFacts(f)
        setFailure(null)
      })
      .catch((e: unknown) => {
        if (live) setFailure(formatErrorMessage(e, HELD_CHECK_WORDS.readFailed))
      })
    return () => {
      live = false
    }
  }, [enabled, todayYmd, tick])

  return { facts: enabled ? facts : null, failure: enabled ? failure : null, retry: heldChecksChanged }
}
