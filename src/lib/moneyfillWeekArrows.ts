/**
 * Moneyfill's two week arrows, **‹** and **›**, beside *Close out: Week of …* (finding 961, finding 956's fault on
 * another page). Each drew about 27 px wide and 23 tall on a phone, 9 px from the other, so a thumb aimed at one
 * could land on its neighbour and move the close a week the wrong way.
 *
 * At a desk each keeps the size its padding gives it. On a phone each grows to a fingertip both ways (`phoneTall`).
 * The box is the press, border and all, so it grows in sight and nothing is given back to the row.
 */
import type { CSSProperties } from 'react'
import { phoneTall } from './phonePressFloor'

/** No floor of its own at a desk: the padding sizes the box there. */
const DESK_FLOOR_PX = 0

export const MONEYFILL_WEEK_ARROW: CSSProperties = {
  minWidth: phoneTall(DESK_FLOOR_PX),
  minHeight: phoneTall(DESK_FLOOR_PX),
}
