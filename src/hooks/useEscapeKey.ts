/**
 * Escape closes a window drawn by hand (finding 995, v2.9453): a `role="dialog"` div that is not one of the shared
 * sheets has no key of its own, so only its Close press closed it. `active` is the window being open. A press some
 * other handler already took (`defaultPrevented`, a field's own Escape) is left to it.
 */
import { useEffect, useRef } from 'react'

export function useEscapeKey(active: boolean, onEscape: () => void): void {
  const latest = useRef(onEscape)
  useEffect(() => {
    latest.current = onEscape
  })
  useEffect(() => {
    if (!active) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      latest.current()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [active])
}
