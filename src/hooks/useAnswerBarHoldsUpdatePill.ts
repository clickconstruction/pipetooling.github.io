import { useEffect } from 'react'
import { holdUpdatePillForSigning } from '../lib/updatePillSigningHold'

/**
 * While `barUp` is true the *A new version is ready* pill waits (finding 865). An answer bar stands at the foot of
 * the window for the few seconds its answer is held, with the reasons and **Undo** on it, and the pill is pinned to
 * the same foot on a higher layer. The pill comes back when the bar goes, which is when the answer is written or
 * taken back. The hold is the store a paper open to be signed uses (`updatePillSigningHold.ts`).
 */
export function useAnswerBarHoldsUpdatePill(barUp: boolean): void {
  useEffect(() => {
    if (!barUp) return
    return holdUpdatePillForSigning()
  }, [barUp])
}
