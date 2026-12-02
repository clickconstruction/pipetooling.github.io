import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import { NO_CLOCK_BREAK, sameClockBreakDoorState, type ClockBreakDoorPresses, type ClockBreakDoorState } from '../lib/clock/clockBreakDoor'

/**
 * The break's door (punch list #473, step 3, `lib/clock/clockBreakDoor.ts`). `ClockInOutButton` tells it what is
 * true of the break and hands it the three presses. Job Mode's card, where the clock bar is out of sight, reads it
 * and asks. The provider sits inside `UpdateFocusOpenerBridgeProvider`, so it is wherever the clock's bridge is.
 */
type ClockBreakDoorValue = {
  state: ClockBreakDoorState
  /** The clock bar says what is true. A state that draws the same changes nothing. */
  publish: (state: ClockBreakDoorState) => void
  /** The clock bar hands over its presses while mounted, and takes them back with null. */
  register: (presses: ClockBreakDoorPresses | null) => void
  /** Each answers false when no clock bar is mounted to take the press. */
  requestBreak: (about?: string) => boolean
  requestBackToWork: () => boolean
  requestEndBreak: () => boolean
}

const noPress = () => false

/** With no provider above it the door is shut and quiet: a smoke that draws the card or the bar alone needs none. */
const NO_DOOR: ClockBreakDoorValue = {
  state: NO_CLOCK_BREAK,
  publish: () => {},
  register: () => {},
  requestBreak: noPress,
  requestBackToWork: noPress,
  requestEndBreak: noPress,
}

const ClockBreakDoorContext = createContext<ClockBreakDoorValue | null>(null)

export function ClockBreakDoorProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<ClockBreakDoorState>(NO_CLOCK_BREAK)
  const pressesRef = useRef<ClockBreakDoorPresses | null>(null)

  const publish = useCallback((next: ClockBreakDoorState) => {
    setState((prev) => (sameClockBreakDoorState(prev, next) ? prev : next))
  }, [])

  const register = useCallback((presses: ClockBreakDoorPresses | null) => {
    pressesRef.current = presses
  }, [])

  const requestBreak = useCallback((about?: string) => {
    const p = pressesRef.current
    if (!p) return false
    p.takeBreak(about)
    return true
  }, [])

  const requestBackToWork = useCallback(() => {
    const p = pressesRef.current
    if (!p) return false
    p.backToWork()
    return true
  }, [])

  const requestEndBreak = useCallback(() => {
    const p = pressesRef.current
    if (!p) return false
    p.endBreak()
    return true
  }, [])

  const value = useMemo(
    (): ClockBreakDoorValue => ({ state, publish, register, requestBreak, requestBackToWork, requestEndBreak }),
    [state, publish, register, requestBreak, requestBackToWork, requestEndBreak],
  )

  return <ClockBreakDoorContext.Provider value={value}>{children}</ClockBreakDoorContext.Provider>
}

export function useClockBreakDoor(): ClockBreakDoorValue {
  return useContext(ClockBreakDoorContext) ?? NO_DOOR
}
