/**
 * The paper over the whole window, on the signer's page (v2.9279). The page draws a paper in a box that scrolls, half
 * a screen tall, with the signing form under it. The owner's words, with a picture of that box: *can we add a full
 * screen button to be able to see the contract full screen?* One press opens the same paper over the whole window,
 * and one press, or Escape, brings the signer back to the signing form.
 *
 * The page holds nobody to reading to the end before they sign: the form asks for a name and the tick *I have read
 * and agree*, and nothing reads how far the box was scrolled. So the full window changes no rule of the signing.
 *
 * The reader's place is kept both ways. A wider window wraps the words onto fewer lines, so a count of pixels would
 * land somewhere else. The place is kept as a share of the way down: a third of the way down the box is a third of
 * the way down the window.
 *
 * Pure: the words, the place, and where Tab goes while the window is open.
 */

export type PaperWindowLang = 'en' | 'es'

export const PAPER_FULL_WINDOW_WORDS: Readonly<Record<PaperWindowLang, { open: string; back: string; windowName: (paper: string) => string }>> = {
  en: { open: 'Full screen', back: 'Back to signing', windowName: (paper) => `${paper}, full screen` },
  es: { open: 'Pantalla completa', back: 'Volver a firmar', windowName: (paper) => `${paper}, pantalla completa` },
}

/** What a scrolling box says of itself. */
export interface ScrollBox {
  scrollTop: number
  scrollHeight: number
  clientHeight: number
}

function scrollRoom(box: Pick<ScrollBox, 'scrollHeight' | 'clientHeight'>): number {
  const room = box.scrollHeight - box.clientHeight
  return Number.isFinite(room) && room > 0 ? room : 0
}

/** How far down the reader is: 0 at the top, 1 at the end. A box with nothing to scroll is at the top. */
export function readPlace(box: ScrollBox): number {
  const room = scrollRoom(box)
  if (room === 0 || !Number.isFinite(box.scrollTop)) return 0
  return Math.min(1, Math.max(0, box.scrollTop / room))
}

/** Where a box scrolls to, to stand at a place. A place that is no number is the top. */
export function scrollTopForPlace(place: number, box: Pick<ScrollBox, 'scrollHeight' | 'clientHeight'>): number {
  const share = Number.isFinite(place) ? Math.min(1, Math.max(0, place)) : 0
  return Math.round(share * scrollRoom(box))
}

/**
 * Where Tab goes while the window is open, so the cursor never leaves it for the page behind. `at` is the place of
 * the press that has the cursor among the window's `count` presses and links, or -1 when the cursor is on none of
 * them. The answer is the one to take the cursor, or null to let the browser move it.
 */
export function tabWrap(count: number, at: number, back: boolean): number | null {
  if (count <= 0) return null
  if (at < 0 || at >= count) return back ? count - 1 : 0
  if (back && at === 0) return count - 1
  if (!back && at === count - 1) return 0
  return null
}
