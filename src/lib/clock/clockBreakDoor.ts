import type { ClockBreak } from './clockBreak'

/**
 * The break's door between the clock bar and Job Mode's card (punch list #473, step 3).
 *
 * On Job Mode the clock bar is mounted out of sight, so the card draws the break itself. The bar still owns it: the
 * session, the two presses and what the device keeps are `useClockBreak`'s, inside `ClockInOutButton`. The bar tells
 * the door what is true and hands it its three presses. The card reads the door and asks.
 */

/** What the clock bar says of the break, for a screen that draws it elsewhere. */
export type ClockBreakDoorState = {
  /** A session is open and the person clocks out by hand, so Break is offered. */
  offered: boolean
  /** The break in hand on this device, or null. */
  inHand: ClockBreak | null
  /** A press of the two is being sent. */
  sending: 'break' | 'back' | null
}

/** The clock bar's three presses. `takeBreak` may be told the job or bid in words, for the Back to work press. */
export type ClockBreakDoorPresses = {
  takeBreak: (about?: string) => void
  backToWork: () => void
  endBreak: () => void
}

/** No clock bar is mounted, or it has nothing to say: no Break and no break. */
export const NO_CLOCK_BREAK: ClockBreakDoorState = { offered: false, inHand: null, sending: null }

/** Two states that draw the same, so the door tells its readers only of a change. */
export function sameClockBreakDoorState(a: ClockBreakDoorState, b: ClockBreakDoorState): boolean {
  return a.offered === b.offered && a.sending === b.sending && a.inHand === b.inHand
}
