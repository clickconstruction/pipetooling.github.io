/**
 * A refusal's line is brought into view when it draws (finding 1106, punch list #494).
 *
 * A press the database refuses says why in a line beside the thing that was pressed. When that thing sits at the
 * foot of the screen, the line draws under the screen's edge and only a screen reader hears it. So the page moves by
 * the least scroll that shows the line, and not at all when the line already shows.
 */
import { isBodyScrollLockHeld, subscribeBodyScrollLock } from './bodyScrollLock'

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

/** What says whether a window holds the page still, and tells when that changes. `bodyScrollLock` is the one. */
export interface PageHold {
  isHeld: () => boolean
  subscribe: (cb: () => void) => () => void
}

const BODY_SCROLL_LOCK: PageHold = { isHeld: isBodyScrollLockHeld, subscribe: subscribeBodyScrollLock }

/**
 * Brings the line into view once no window holds the page (finding 1107, punch list #494).
 *
 * A refusal mostly draws while the window that made it is still closing. The page is pinned under that window, so a
 * scroll asked then moves nothing, and when the window lets go the lock puts the page back where it was before the
 * window opened. So the ask waits for the lock to be let go, which tells its listeners after it has put the page
 * back. With no window open the ask is made at once. Returns the way to call the wait off, for a line that leaves
 * first.
 */
export function bringRefusalIntoViewOncePageIsFree(
  line: Pick<Element, 'scrollIntoView'> | null | undefined,
  hold: PageHold = BODY_SCROLL_LOCK,
): () => void {
  if (!hold.isHeld()) {
    bringRefusalIntoView(line)
    return () => {}
  }
  let unsubscribe: (() => void) | null = hold.subscribe(() => {
    if (hold.isHeld()) return
    unsubscribe?.()
    unsubscribe = null
    bringRefusalIntoView(line)
  })
  return () => {
    unsubscribe?.()
    unsubscribe = null
  }
}
