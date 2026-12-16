import { useEffect } from 'react'
import { holdUpdatePillForSigning } from '../lib/updatePillSigningHold'

/**
 * While `paperOpen` is true the *A new version is ready* pill waits (finding 836). It comes back when the paper is
 * signed, when the page shows something else, or when the page is left.
 */
export function useSigningHoldsUpdatePill(paperOpen: boolean): void {
  useEffect(() => {
    if (!paperOpen) return
    return holdUpdatePillForSigning()
  }, [paperOpen])
}
