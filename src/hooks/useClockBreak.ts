import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  BACK_TO_WORK_TOAST,
  BREAK_STARTED_TOAST,
  backToWorkClockIn,
  breakClockOut,
  breakInHand,
  breakOffered,
  breakStarted,
  clockBreakStorageKey,
  parseStoredBreak,
  type BreakSession,
  type ClockBreak,
} from '../lib/clock/clockBreak'
import { pressThroughOutbox, type PressOutcome } from '../lib/offline/pressThroughOutbox'
import { KEPT_ON_PHONE_WORDS, pressIdOfSession } from '../lib/offline/pendingSession'
import { formatErrorMessage } from '../utils/errorHandling'
import { useToastContext } from '../contexts/ToastContext'

function readKept(userId: string | null | undefined): ClockBreak | null {
  if (!userId || typeof localStorage === 'undefined') return null
  try {
    return parseStoredBreak(localStorage.getItem(clockBreakStorageKey(userId)))
  } catch {
    return null
  }
}

function writeKept(userId: string, brk: ClockBreak | null): void {
  if (typeof localStorage === 'undefined') return
  try {
    if (brk) localStorage.setItem(clockBreakStorageKey(userId), JSON.stringify(brk))
    else localStorage.removeItem(clockBreakStorageKey(userId))
  } catch {
    // A device that cannot keep it still takes the break: the bar falls back to plain Clock In.
  }
}

export type UseClockBreakInput = {
  userId: string | null | undefined
  /** The open session, or null off the clock. */
  session: BreakSession | null
  /** The schedule clocks this person in and out, so the bar has no Clock Out and no Break. */
  salaried: boolean
  /** The open session's job or bid in words, when the bar knows them. */
  about: string
  /** Another clock press is in flight. */
  busy: boolean
  /** The clock in's own gate: a job closed to this person for papers turns the press aside. */
  turnedAside: (jobLedgerId: string | null) => boolean
  /** A press of the two is being sent, so the bar holds its other clock presses. */
  onSending?: (sending: boolean) => void
  /** The clock out was sent: the bar closes its session and reads again. */
  onBreakSent: (sent: { session: BreakSession; outcome: PressOutcome; pressedAtMs: number }) => void | Promise<void>
  /** The clock in was sent: the bar opens its session and reads again. */
  onBackSent: (sent: { outcome: PressOutcome; pressedAtMs: number }) => void | Promise<void>
}

/**
 * The break on the clock bar (punch list #473): **Break** is a clock out with no window, **Back to work** a clock in
 * on the same job or bid with the same plan. The rule and the words are `src/lib/clock/clockBreak.ts`. This hook
 * keeps the break in hand on the device and sends the two presses through the outbox, as every clock press goes.
 */
export function useClockBreak({ userId, session, salaried, about, busy, turnedAside, onSending, onBreakSent, onBackSent }: UseClockBreakInput) {
  const { showToast } = useToastContext()
  const [kept, setKept] = useState<ClockBreak | null>(() => readKept(userId))
  const [sending, setSending] = useState<'break' | 'back' | null>(null)
  const [nowMs, setNowMs] = useState(() => Date.now())

  useEffect(() => {
    setKept(readKept(userId))
  }, [userId])

  const sessionOpen = session != null
  const inHand = useMemo(() => breakInHand(kept, { sessionOpen, nowMs }), [kept, sessionOpen, nowMs])

  // A break that is over is forgotten: a session is open again, or the day turned.
  useEffect(() => {
    if (!kept || inHand || !userId) return
    writeKept(userId, null)
    setKept(null)
  }, [kept, inHand, userId])

  // The line counts up once a second, and only while a break is in hand.
  useEffect(() => {
    if (!inHand) return
    setNowMs(Date.now())
    const t = window.setInterval(() => setNowMs(Date.now()), 1000)
    return () => window.clearInterval(t)
  }, [inHand])

  // `aboutFrom` is the job or bid in words from a screen that knows it better than the bar: Job Mode's card.
  const takeBreak = useCallback(async (aboutFrom?: string) => {
    if (!userId || !session || salaried || busy || sending) return
    const words = aboutFrom?.trim() || about
    setSending('break')
    onSending?.(true)
    try {
      const pressedAtMs = Date.now()
      const pressId = pressIdOfSession(session.id)
      // The same press a clock out sends, with nothing asked first: no card check, no review, no list of the day's bids.
      const outcome = await pressThroughOutbox(
        {
          kind: 'clock-out',
          userId,
          pressedAt: pressedAtMs,
          payload: { sessionId: pressId ? null : session.id, sessionPressId: pressId, ...breakClockOut(session) },
          about: words,
          door: '/dashboard',
          dependsOn: pressId,
        },
        { forceQueue: pressId != null },
      )
      if (outcome.kind === 'refused') throw new Error(outcome.message)
      if (outcome.kind === 'failed') throw outcome.error
      const brk = breakStarted(session, pressedAtMs, words)
      writeKept(userId, brk)
      setNowMs(pressedAtMs)
      // The bar closes its session in the same turn the break is kept, so no draw reads a break beside an open session.
      const barDone = onBreakSent({ session, outcome, pressedAtMs })
      setKept(brk)
      await barDone
      showToast(outcome.kind === 'queued' ? KEPT_ON_PHONE_WORDS : BREAK_STARTED_TOAST, 'success')
    } catch (e) {
      showToast(formatErrorMessage(e, 'The break did not start'), 'error')
    } finally {
      setSending(null)
      onSending?.(false)
    }
  }, [userId, session, salaried, busy, sending, about, onSending, onBreakSent, showToast])

  const backToWork = useCallback(async () => {
    if (!userId || !inHand || busy || sending) return
    if (turnedAside(inHand.jobLedgerId)) return
    setSending('back')
    onSending?.(true)
    try {
      const pressedAtMs = Date.now()
      const outcome = await pressThroughOutbox({
        kind: 'clock-in',
        userId,
        pressedAt: pressedAtMs,
        payload: backToWorkClockIn(inHand),
        about: inHand.about,
        door: '/dashboard',
      })
      if (outcome.kind === 'refused') throw new Error(outcome.message)
      if (outcome.kind === 'failed') throw outcome.error
      // The press is sent. The line stays until the bar has its session, so the bar never falls back to plain Clock In between.
      try {
        await onBackSent({ outcome, pressedAtMs })
      } finally {
        writeKept(userId, null)
        setKept(null)
      }
      showToast(outcome.kind === 'queued' ? KEPT_ON_PHONE_WORDS : BACK_TO_WORK_TOAST, 'success')
    } catch (e) {
      showToast(formatErrorMessage(e, 'The clock did not start again'), 'error')
    } finally {
      setSending(null)
      onSending?.(false)
    }
  }, [userId, inHand, busy, sending, turnedAside, onSending, onBackSent, showToast])

  /** Done for the day, or a clock in on something else: the break is forgotten and the bar is plain again. */
  const endBreak = useCallback(() => {
    if (userId) writeKept(userId, null)
    setKept(null)
  }, [userId])

  return {
    /** Break is drawn beside Clock Out. */
    offered: breakOffered({ sessionOpen, salaried }),
    /** The break in hand, or null. */
    inHand,
    nowMs,
    sending,
    takeBreak,
    backToWork,
    endBreak,
  }
}
