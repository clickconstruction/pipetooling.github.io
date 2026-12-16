import { useCallback, useEffect, useRef } from 'react'
import { LIEN_WINDOW_RETURN_LATE_SAVE_MS, lienWindowReturnArmed, lienWindowReturnLateSave, lienWindowReturnStep, type LienWindowReturn } from '../lib/jobs/lienWindowReturn'

/**
 * Back to the Lien window after Edit Job (finding 873, call 1): the opener's side of `lienWindowReturn.ts`. `arm` when
 * a Retainage tab door closes the window for Edit Job, `saved` from Edit Job's saved word, and `reopen` is called once
 * Edit Job has closed after a save. A save whose word lands just after the close (the box saved by the close press
 * itself, finding 977) opens the window too, for `LIEN_WINDOW_RETURN_LATE_SAVE_MS` after the close.
 */
export function useLienWindowReturn<T>(editJobOpen: boolean, reopen: (what: T) => void): { arm: (what: T) => void; saved: () => void } {
  const pending = useRef<LienWindowReturn<T> | null>(null)
  const reopenRef = useRef(reopen)
  reopenRef.current = reopen
  const lateTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const endLateWait = useCallback(() => {
    if (lateTimer.current != null) clearTimeout(lateTimer.current)
    lateTimer.current = null
  }, [])
  useEffect(() => {
    const step = lienWindowReturnStep(pending.current, editJobOpen)
    pending.current = step.pending
    endLateWait()
    if (step.reopen != null) reopenRef.current(step.reopen)
    else if (step.pending?.closed) {
      const waiting = step.pending
      lateTimer.current = setTimeout(() => {
        if (pending.current === waiting) pending.current = null
        lateTimer.current = null
      }, LIEN_WINDOW_RETURN_LATE_SAVE_MS)
    }
  }, [editJobOpen, endLateWait])
  useEffect(() => endLateWait, [endLateWait])
  const arm = useCallback((what: T) => {
    endLateWait()
    pending.current = lienWindowReturnArmed(what)
  }, [endLateWait])
  const saved = useCallback(() => {
    const step = lienWindowReturnLateSave(pending.current)
    pending.current = step.pending
    if (step.reopen != null) {
      endLateWait()
      reopenRef.current(step.reopen)
    }
  }, [endLateWait])
  return { arm, saved }
}
