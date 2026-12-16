/**
 * The Checklist's row of tabs on a phone (finding 955). The row scrolls sideways and the page's title floats over
 * its right end behind a fade. A lit tab that lay under the title was counted as in view, since it was inside the
 * row's own width, so nothing said which tab was open. And the row was never scrolled on a first open: the page
 * was still loading when the scroll looked for it.
 *
 * Pure: the page measures the row, the lit tab and the title, and sets the row's scroll to what comes back.
 */

/** The room left of a tab scrolled to the row's start, as v2.1970 left it. */
export const TAB_STRIP_LEAD_PX = 16

/** How much of the title's fade a tab may lie under: the fade is clear at its start, so words still read there. */
export const TAB_STRIP_FADE_CLEAR_PX = 16

export type TabStripMeasure = {
  /** The lit tab's left edge inside the row's content. */
  tabLeft: number
  tabWidth: number
  /** Where the row is scrolled to now. */
  scrollLeft: number
  /** The row's own width on the screen. */
  stripWidth: number
  /** The floating title's width, fade and all. None when the title is not drawn. */
  titleWidth: number
}

/**
 * Where to scroll the row so the lit tab is seen whole, clear of the title: `null` when it already is.
 * A tab off the left end comes to the row's start. A tab off the right end, or under the title, comes just left of
 * the title. A tab wider than the clear room shows its start.
 */
export function litTabScrollLeft(m: TabStripMeasure): number | null {
  const cover = Math.max(0, m.titleWidth - TAB_STRIP_FADE_CLEAR_PX)
  const clearWidth = Math.max(0, m.stripWidth - cover)
  const left = m.tabLeft
  const right = m.tabLeft + m.tabWidth
  if (left >= m.scrollLeft && right <= m.scrollLeft + clearWidth) return null
  if (left < m.scrollLeft || m.tabWidth + TAB_STRIP_LEAD_PX >= clearWidth) return Math.max(0, left - TAB_STRIP_LEAD_PX)
  return Math.max(0, right - clearWidth)
}
