import { useLayoutEffect, type RefObject } from 'react'
import { scrollLeftToShow } from '../lib/scrollLeftToShow'

/** How much of the neighbouring pill stays in view beside the lit one, in pixels. */
export const LIT_PILL_PEEK = 24

/** How a row of tabs marks its lit pill. */
export const LIT_CURRENT = '[aria-current="true"]'
/** How a row of toggle presses marks its lit one, as the Permits step strip does. */
export const LIT_PRESSED = '[aria-pressed="true"]'
/** How a tablist marks its selected tab, as the People page's row of sections does (v2.8130). */
export const LIT_SELECTED = '[aria-selected="true"]'

/**
 * Keeps the lit pill of a sideways row of pills in view (v2.7878). The row marks its lit pill
 * with `aria-current="true"`, or with whatever `litSelector` names (v2.7902, the Permits step
 * strip, whose presses carry `aria-pressed`). The hook reads where that pill sits and moves the
 * row sideways, and only the row: it sets `scrollLeft` and never calls `scrollIntoView`, which
 * can move the page.
 *
 * `peek` is how much of the neighbour stays in view (`LIT_PILL_PEEK` unless a row says more: a row whose pills have
 * wide padding shows only that padding in 24 px, which reads as the row's end).
 *
 * It runs when the row first draws, when `litKey` changes (the lit pill, and anything that adds or
 * removes a pill) and when the window changes width.
 */
export function useLitPillInView(rowRef: RefObject<HTMLElement | null>, litKey: string, litSelector: string = LIT_CURRENT, peek: number = LIT_PILL_PEEK): void {
  useLayoutEffect(() => {
    const show = () => {
      const row = rowRef.current
      const lit = row?.querySelector<HTMLElement>(litSelector)
      if (!row || !lit) return
      const rowBox = row.getBoundingClientRect()
      const litBox = lit.getBoundingClientRect()
      const next = scrollLeftToShow({
        scrollLeft: row.scrollLeft,
        viewWidth: row.clientWidth,
        // The browser rounds both widths, which can leave the last pill a fraction of a pixel short. One
        // more pixel of room lets the answer reach the true end, where the browser stops it anyway.
        contentWidth: row.scrollWidth + 1,
        itemLeft: litBox.left - rowBox.left + row.scrollLeft,
        itemWidth: litBox.width,
        peek,
      })
      if (next !== row.scrollLeft) row.scrollLeft = next
    }
    show()
    window.addEventListener('resize', show)
    return () => window.removeEventListener('resize', show)
  }, [rowRef, litKey, litSelector, peek])
}
