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

/**
 * A person's name at the head of a Day row (run 23, finding 964). The name is the one piece of the row with no
 * bound on its length, so it is the piece that gives way: it may shrink, and a name too long for its share goes
 * to a second line, whole. Before, nothing let it shrink and the status beside it took the squeeze: a company
 * with a five-word name read *F..* where every other row read *Free*.
 */
export const AGENDA_NAME: CSSProperties = {
  flex: '0 1 auto',
  minWidth: 0,
  whiteSpace: 'normal',
  overflowWrap: 'anywhere',
  fontWeight: 600,
  fontSize: '0.875rem',
  color: 'var(--text-strong)',
  textAlign: 'left',
}

/**
 * The row's status: *Free*, or the day's first and last hour and its count of stops. It is short by its making,
 * so it is drawn whole on one line and never shrinks. Its left margin takes the row's spare width, which keeps
 * the status and the presses after it at the row's right edge.
 */
export const AGENDA_STATUS: CSSProperties = {
  flex: 'none',
  marginLeft: 'auto',
  fontSize: '0.75rem',
  color: 'var(--text-muted)',
  textAlign: 'right',
  whiteSpace: 'nowrap',
}

