/**
 * How the Lien desk's To do view holds its three parts: the lien month, the find box and the list of rows
 * (punch list #352, PR 0).
 *
 * Until v2.9152 a computer kept the month and the find box put and scrolled the list under them (`pinned`). On a phone the
 * month's five cards stand one over the other and are taller than the screen, so a list that took "what is left"
 * got nothing: measured on 2026-11-13, its window was 26 px tall and below the bottom of the panel, and no row
 * could be reached. There the three scroll as one page (`one-page`) and the list does not scroll by itself.
 *
 * Exactly one thing scrolls in either mode. Two scrollers, one inside the other, is the trap a thumb falls in.
 *
 * Since v2.7367 (punch list #362, step 1) a computer is one page too wherever the Board leaves the list too little
 * room. The Board took the top of To do in v2.7332 and stands about 600 px tall; measured on 2026-11-15, the list
 * under it had 91 px at 1440 x 900 and started below the bottom of the screen at 1024 x 768. `lienDoNowListRoom`
 * is what is left for the list, from the frame's, the Board's and the find box's measured heights; under
 * `LIEN_DO_NOW_MIN_LIST_PX` the three scroll as one page and the find box pins to the top (`LienDoNowBar`). On a
 * screen tall enough to show the picture and a working list together, the Board stayed put until v2.9152.
 *
 * Since v2.9152 (punch list #462, step 1; the owner's words of 2026-12-01, *the user should be able to scroll down
 * the entire page and not have the top section locked in place*) a computer is one page whatever its height. The
 * Board had grown to 925 px, so only a window about 1,460 px tall held it, and the list under it got a 406 px strip
 * for 1,762 px of rows: the biggest screens had the smallest list. `PINNED`, the room and the line stay in this file
 * until the card's step 3, so this step goes back with one revert.
 */
import type { CSSProperties } from 'react'

export type LienDoNowFrame = {
  mode: 'pinned' | 'one-page'
  /** The style of the box that holds the month, the find box and the list. */
  frame: CSSProperties
  /** Whether the list of rows is its own scroller. */
  listScrolls: boolean
}

const PINNED: LienDoNowFrame = {
  mode: 'pinned',
  frame: { display: 'grid', gridTemplateRows: 'auto auto minmax(0, 1fr)', minHeight: 0, overflow: 'hidden' },
  listScrolls: true,
}

const ONE_PAGE: LienDoNowFrame = {
  mode: 'one-page',
  frame: { minHeight: 0, overflowX: 'hidden', overflowY: 'auto', WebkitOverflowScrolling: 'touch', overscrollBehavior: 'contain' },
  listScrolls: false,
}

/** The list stays its own scroller only while it has this much of the screen: about five rows. */
export const LIEN_DO_NOW_MIN_LIST_PX = 320

/** The measured heights of the To do view's parts, in px; null (or 0) while a part is not yet measured. */
export type LienDoNowRoom = { frame: number | null; board: number | null; bar: number | null }

/** What the Board and the find box leave for the list; null while the frame or the Board is not measured. */
export function lienDoNowListRoom(room: LienDoNowRoom): number | null {
  if (!room.frame || !room.board || room.frame <= 0 || room.board <= 0) return null
  return Math.max(0, room.frame - room.board - Math.max(0, room.bar ?? 0))
}

/** The frame the desk had on a tall computer until v2.9152, kept until punch list #462's step 3 takes it out. */
export const LIEN_DO_NOW_PINNED_FRAME: LienDoNowFrame = PINNED

/**
 * One page on every screen (v2.9152, punch list #462 step 1): the Board, the find box and the list scroll together,
 * and the list is never its own scroller. `oneColumn` is the desk drawn in one column (a phone, the stacked layout,
 * or the Board's columns stacked under 760 px) and `room` is what `useLienDoNowRoom` measured. Neither decides the
 * frame any more. Both stay in the call until step 3.
 */
export function lienDoNowFrame(_oneColumn?: boolean, _room?: LienDoNowRoom | null): LienDoNowFrame {
  return ONE_PAGE
}

/**
 * How much of the list is on screen while its first row still is: the px between the Board's bottom edge, less the
 * find box under it, and the scroller's bottom, never under 0. Null once the Board's bottom edge has scrolled past
 * the top, where the reader is somewhere down the list and its start is out of view.
 */
export function lienDoNowListInView(at: { boardBottom: number; barHeight: number; scrollerTop: number; scrollerBottom: number }): number | null {
  if (at.boardBottom < at.scrollerTop) return null
  return Math.max(0, Math.round(at.scrollerBottom - at.boardBottom - Math.max(0, at.barHeight)))
}

/**
 * Whether a pressed bin brings the list up (v2.9152). With one page on every screen a press would scroll the Board
 * away on a tall window too, where the Board and the first rows already stand together. So the page keeps its place
 * only when the list's start is on screen with `LIEN_DO_NOW_MIN_LIST_PX` or more under it. A laptop never has that,
 * and a reader down the list is brought to its top, both as before.
 */
export function lienDoNowPressBringsList(listInViewPx: number | null): boolean {
  return listInViewPx == null || listInViewPx < LIEN_DO_NOW_MIN_LIST_PX
}

/**
 * Whether the find box has reached the top of the scroller and stands pinned there: the page has moved, and the
 * bar's top is at the scroller's. Until then it sits under the Board and shows the find alone.
 */
export function lienDoNowBarStuck(at: { barTop: number; scrollerTop: number; scrollTop: number }): boolean {
  return at.scrollTop > 0 && at.barTop <= at.scrollerTop + 1
}

/**
 * Where the page stands with the Board just out of view and the find box at the top (v2.7367): the scroller's
 * own offset of the Board's bottom edge. A pressed bin brings the page there, so the narrowed list starts
 * right under the pinned find box wherever the reader was.
 */
export function lienDoNowListTop(at: { boardBottom: number; scrollerTop: number; scrollTop: number }): number {
  return Math.max(0, Math.round(at.boardBottom - at.scrollerTop + at.scrollTop))
}

/**
 * Where a pressed month zone brings the reader on a phone: the first group of rows, or the empty line when the zone
 * holds none. On a phone the zones' cards fill the screen, so a press that only narrowed the list changed nothing a
 * person could see.
 */
export const LIEN_DO_NOW_ROWS_SELECTOR = '[data-lien-next-up-group], [data-lien-next-up="empty"]'
