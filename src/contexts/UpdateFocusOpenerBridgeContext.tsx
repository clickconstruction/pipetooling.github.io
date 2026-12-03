import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  type ReactNode,
} from 'react'
import { ClockBreakDoorProvider } from './ClockBreakDoorContext'

export type UpdateFocusApplyDirectOpts = {
  jobLedgerId: string | null
  bidId: string | null
  notes: string
  /**
   * Job Mode's On my way and I'm here (v2.5573): the new session's leg. `on-the-way` stamps `travel_started_at`,
   * `on-site` stamps `arrived_at`, on the row this call inserts (or, for a salaried person, updates). Omitted: no stamp.
   */
  travel?: 'on-the-way' | 'on-site'
  /** What the press is about, for the outbox's list (punch list #163 PR 2): the job's name. */
  about?: string
}

export type UpdateFocusApplyDirectResult = {
  ok: boolean
  error: string | null
}

export type UpdateFocusApplyDirectFn = (
  opts: UpdateFocusApplyDirectOpts,
) => Promise<UpdateFocusApplyDirectResult>

type UpdateFocusOpenerBridgeContextValue = {
  registerUpdateFocusOpener: (opener: (() => void) | null) => void
  requestOpenUpdateFocus: () => void
  registerUpdateFocusApplyDirect: (apply: UpdateFocusApplyDirectFn | null) => void
  applyUpdateFocusDirect: UpdateFocusApplyDirectFn
  /** ClockInOutButton registers its guarded clock-out entry (tally gate + review modal) here so Job Mode can offer Clock Out (v2.2558). */
  registerClockOutOpener: (opener: (() => void) | null) => void
  /** Returns false when no clock-out opener is mounted (e.g. salaried users). */
  requestClockOut: () => boolean
  /**
   * Job Mode's card registers its On my way opener while mounted (punch list #189, the Leaving PR): the sheet for the
   * day's next job. The opener answers false when the day has no next job, so the caller falls back to Update Focus.
   */
  registerOnMyWayOpener: (opener: (() => boolean) | null) => void
  /** Returns false when no card is mounted (another page) or the day has no next job. */
  requestOnMyWay: () => boolean
  /**
   * Job Mode's card listens (punch list #189, PR 8): the open session changed under ClockInOutButton — a clock-in, a
   * job change, a clock-out — so the card reloads at once instead of waiting for a live update. Returns the unsubscribe.
   */
  subscribeSessionChanges: (listener: () => void) => () => void
  notifySessionChanged: () => void
}

const UpdateFocusOpenerBridgeContext =
  createContext<UpdateFocusOpenerBridgeContextValue | null>(null)

export function UpdateFocusOpenerBridgeProvider({ children }: { children: ReactNode }) {
  const openerRef = useRef<(() => void) | null>(null)
  const applyDirectRef = useRef<UpdateFocusApplyDirectFn | null>(null)
  const clockOutOpenerRef = useRef<(() => void) | null>(null)
  const onMyWayOpenerRef = useRef<(() => boolean) | null>(null)
  const sessionListenersRef = useRef(new Set<() => void>())

  const registerUpdateFocusOpener = useCallback((opener: (() => void) | null) => {
    openerRef.current = opener
  }, [])

  const requestOpenUpdateFocus = useCallback(() => {
    openerRef.current?.()
  }, [])

  const registerUpdateFocusApplyDirect = useCallback(
    (apply: UpdateFocusApplyDirectFn | null) => {
      applyDirectRef.current = apply
    },
    [],
  )

  const applyUpdateFocusDirect = useCallback<UpdateFocusApplyDirectFn>(async (opts) => {
    const fn = applyDirectRef.current
    if (!fn) {
      return { ok: false, error: 'Update focus is not available right now.' }
    }
    return fn(opts)
  }, [])

  const registerClockOutOpener = useCallback((opener: (() => void) | null) => {
    clockOutOpenerRef.current = opener
  }, [])

  const requestClockOut = useCallback(() => {
    const fn = clockOutOpenerRef.current
    if (!fn) return false
    fn()
    return true
  }, [])

  const registerOnMyWayOpener = useCallback((opener: (() => boolean) | null) => {
    onMyWayOpenerRef.current = opener
  }, [])

  const requestOnMyWay = useCallback(() => {
    const fn = onMyWayOpenerRef.current
    if (!fn) return false
    return fn()
  }, [])

  const subscribeSessionChanges = useCallback((listener: () => void) => {
    sessionListenersRef.current.add(listener)
    return () => {
      sessionListenersRef.current.delete(listener)
    }
  }, [])

  const notifySessionChanged = useCallback(() => {
    for (const fn of [...sessionListenersRef.current]) fn()
  }, [])

  const value = useMemo(
    (): UpdateFocusOpenerBridgeContextValue => ({
      registerUpdateFocusOpener,
      requestOpenUpdateFocus,
      registerUpdateFocusApplyDirect,
      applyUpdateFocusDirect,
      registerClockOutOpener,
      requestClockOut,
      registerOnMyWayOpener,
      requestOnMyWay,
      subscribeSessionChanges,
      notifySessionChanged,
    }),
    [
      registerUpdateFocusOpener,
      requestOpenUpdateFocus,
      registerUpdateFocusApplyDirect,
      applyUpdateFocusDirect,
      registerClockOutOpener,
      requestClockOut,
      registerOnMyWayOpener,
      requestOnMyWay,
      subscribeSessionChanges,
      notifySessionChanged,
    ],
  )

  return (
    <UpdateFocusOpenerBridgeContext.Provider value={value}>
      {/* The break's door rides with the clock's bridge (punch list #473, step 3). */}
      <ClockBreakDoorProvider>{children}</ClockBreakDoorProvider>
    </UpdateFocusOpenerBridgeContext.Provider>
  )
}

const NO_SESSION_NEWS = () => () => {}

/**
 * The clock's changes alone, for a press that only wants to read again when the person clocks in or
 * out (the Dashboard's Paint a map, punch list #392). With no provider above it there is no news,
 * and it does not throw: the Dashboard's top row is drawn in smokes with no bridge.
 */
export function useSessionChanges(): UpdateFocusOpenerBridgeContextValue['subscribeSessionChanges'] {
  return useContext(UpdateFocusOpenerBridgeContext)?.subscribeSessionChanges ?? NO_SESSION_NEWS
}

export function useUpdateFocusOpenerBridge(): UpdateFocusOpenerBridgeContextValue {
  const ctx = useContext(UpdateFocusOpenerBridgeContext)
  if (!ctx) {
    throw new Error(
      'useUpdateFocusOpenerBridge must be used within UpdateFocusOpenerBridgeProvider',
    )
  }
  return ctx
}
