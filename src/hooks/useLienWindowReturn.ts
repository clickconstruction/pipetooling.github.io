import { useCallback, useEffect, useRef } from 'react'
import { lienWindowReturnArmed, lienWindowReturnSaved, lienWindowReturnStep, type LienWindowReturn } from '../lib/jobs/lienWindowReturn'

/**
 * Back to the Lien window after Edit Job (finding 873, call 1): the opener's side of `lienWindowReturn.ts`. `arm` when
 * a Retainage tab door closes the window for Edit Job, `saved` from Edit Job's saved word, and `reopen` is called once
 * Edit Job has closed after a save.
 */
export function useLienWindowReturn<T>(editJobOpen: boolean, reopen: (what: T) => void): { arm: (what: T) => void; saved: () => void } {
  const pending = useRef<LienWindowReturn<T> | null>(null)
  const reopenRef = useRef(reopen)
  reopenRef.current = reopen
  useEffect(() => {
    const step = lienWindowReturnStep(pending.current, editJobOpen)
    pending.current = step.pending
    if (step.reopen != null) reopenRef.current(step.reopen)
  }, [editJobOpen])
  const arm = useCallback((what: T) => {
    pending.current = lienWindowReturnArmed(what)
  }, [])
  const saved = useCallback(() => {
    pending.current = lienWindowReturnSaved(pending.current)
  }, [])
  return { arm, saved }
}
