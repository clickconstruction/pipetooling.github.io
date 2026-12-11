/**
 * A refusal's line is brought into view when it draws (finding 1106, punch list #494).
 *
 * A press the database refuses says why in a line beside the thing that was pressed. When that thing sits at the
 * foot of the screen, the line draws under the screen's edge and only a screen reader hears it. So the page moves by
 * the least scroll that shows the line, and not at all when the line already shows.
 */

/** The least scroll that shows the line: to the nearest edge, and none when it is already in view. */
export const REFUSAL_IN_VIEW: ScrollIntoViewOptions = { block: 'nearest', inline: 'nearest' }

/**
 * The room the line keeps from the screen's edges, as its `scrollMargin`: the app's top bar and its bottom bar,
 * and a little air. Without it the nearest edge would leave the line under the phone's tab bar.
 */
export const REFUSAL_SCROLL_MARGIN = 'calc(var(--app-top-chrome, 0px) + 0.75rem) 0 calc(var(--app-bottom-chrome, 0px) + 0.75rem)'

/**
 * Brings the line into view. True when the page was asked to move it. A line that is not drawn, or a browser with no
 * `scrollIntoView`, is left alone and answers false.
 */
export function bringRefusalIntoView(line: Pick<Element, 'scrollIntoView'> | null | undefined): boolean {
  if (!line || typeof line.scrollIntoView !== 'function') return false
  line.scrollIntoView(REFUSAL_IN_VIEW)
  return true
}
