import { useEffect, type RefObject } from 'react'

/**
 * A window takes the cursor when it opens and hands it back when it closes (findings 651, 655 and 656, the walks of
 * 2026-11-30). The Contract library opened with the cursor still on the press behind it, and its delete confirms
 * with the cursor on **Delete…** under them, so a keyboard reader typed into the page below. When one closed, the
 * cursor fell to the page itself and the reader started over from the top.
 *
 * `first` is what takes the cursor: a heading with `tabIndex={-1}`, or a confirm's **Cancel**. On the way out the
 * cursor goes back to whatever held it when the window opened. When that is gone, a paper's **Delete…** after the
 * delete, `elsewhere` names the next best place.
 */
export function useWindowCursor(open: boolean, first: RefObject<HTMLElement | null>, elsewhere?: () => HTMLElement | null): void {
  useEffect(() => {
    if (!open) return
    const held = document.activeElement
    const opener = held instanceof HTMLElement && held !== document.body ? held : null
    first.current?.focus()
    return () => {
      const back = opener?.isConnected ? opener : (elsewhere?.() ?? null)
      back?.focus()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `elsewhere` is read once, on the way out
  }, [open, first])
}
