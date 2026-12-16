/**
 * The clock-in place, said once to whoever listens (punch list #504, PR 2). A clock in is saved first and its place
 * is patched on afterwards (`patchClockPunchSessionLocations.ts`), from four different presses of the clock. This
 * lets the one question (`ClockInAwayAsk`) hear every one of them without each press knowing about it.
 *
 * Nothing is kept: a place said with nobody listening is gone, and the question is simply not asked.
 */
import type { PressPoint } from './pressPlace'

export type ClockInPlace = PressPoint & { sessionId: string }

const listeners = new Set<(place: ClockInPlace) => void>()

/** Hear each clock-in place as it is saved. The answer stops the listening. */
export function subscribeClockInPlace(listener: (place: ClockInPlace) => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Say a clock-in place. A listener that throws never stops the clock or the other listeners. */
export function publishClockInPlace(place: ClockInPlace): void {
  for (const listener of [...listeners]) {
    try {
      listener(place)
    } catch {
      /* the place is already saved; the question is the only thing lost */
    }
  }
}
