/**
 * The two small presses at the end of a person's row on the Schedule's Day list (finding 956): **+** adds a job,
 * **⇅** reorders the day. Each was a box 28 px square, and the list is the phone's own drawing of the day, so a
 * thumb had 28 px to land on, one row under another.
 *
 * The box keeps its size. The press around it grows to a fingertip on a phone (`phoneTall`), and gives the height
 * it grew by back to the row (`phoneGiveBack`), so no row is taller than it was drawn. Pure: two style objects.
 */
import type { CSSProperties } from 'react'
import { phoneGiveBack, phoneTall } from './phonePressFloor'

/** The grey box's side, as it was: 1.75rem. */
export const AGENDA_PRESS_BOX_PX = 28

/** The press itself: no fill of its own, a fingertip each way on a phone, the box's size at a desk. */
export const AGENDA_PRESS: CSSProperties = {
  minWidth: phoneTall(AGENDA_PRESS_BOX_PX),
  minHeight: phoneTall(AGENDA_PRESS_BOX_PX),
  padding: 0,
  margin: `${phoneGiveBack(AGENDA_PRESS_BOX_PX)} 0`,
  border: 'none',
  background: 'none',
  cursor: 'pointer',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  flex: 'none',
}

/** The grey box drawn inside the press, the size the whole button used to be. */
export const AGENDA_PRESS_BOX: CSSProperties = {
  width: AGENDA_PRESS_BOX_PX,
  height: AGENDA_PRESS_BOX_PX,
  borderRadius: 6,
  background: 'var(--bg-muted)',
  color: 'var(--text-faint)',
  fontWeight: 600,
  lineHeight: 1,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
}
