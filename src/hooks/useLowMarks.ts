import { useEffect, useState } from 'react'
import type { PartLowMark } from '../lib/materials/lowMark'
import { lowMarksKept, readLowMarksShared } from '../lib/materials/lowMarkIo'

const NONE: PartLowMark[] = []

/**
 * The office's own low marks for a Running low list (punch list #503, call 2): every marked part, through the one
 * read the lists of a visit share (`readLowMarksShared`). It answers what was read last at once, reads when the list
 * is drawn, and reads again when the page comes back to the front. `failed` is true while the newest read could not
 * answer: the list then goes by the pace alone and says so. Hand `parts` to `marksByKey`.
 */
export function useLowMarks(read: () => Promise<{ parts: PartLowMark[]; error: string | null }> = readLowMarksShared): { parts: PartLowMark[]; failed: boolean } {
  const [state, setState] = useState<{ parts: PartLowMark[]; failed: boolean }>(() => ({ parts: lowMarksKept() ?? NONE, failed: false }))

  useEffect(() => {
    let live = true
    const ask = () => {
      void read().then((r) => {
        if (!live) return
        // A read that failed keeps the marks already drawn, so a row does not leave the list on a lost signal.
        setState((was) => (r.error ? (was.failed ? was : { parts: was.parts, failed: true }) : { parts: r.parts, failed: false }))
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
  }, [read])

  return state
}
