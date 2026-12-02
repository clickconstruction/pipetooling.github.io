import { denverCalendarDayKey, formatDenverTimeOnly } from '../../utils/dateUtils'
import { val } from '../valuesInPlace'

/**
 * A break in one press (punch list #473, an estimator's ask of 2026-12-02).
 *
 * A break is a quick clock out and a quick clock in. **Break** ends the open session with no window, on the
 * session's own job or bid and with its own note. **Back to work** starts the next session on that job or bid with
 * that note. The time between is not on the clock, so it is not paid. Nothing new is stored on the server: a break
 * is the gap between two sessions, and this device alone remembers that the gap in hand is a break.
 *
 * Everything the clock out review asks for (the card check, the note, the day's bids, the crew review) is skipped on
 * purpose. It still comes once, at the Clock Out that ends the day.
 */

/** The open session, as the clock bar holds it. */
export type BreakSession = {
  id: string
  work_date: string
  notes: string
  job_ledger_id: string | null
  bid_id: string | null
}

/** What this device keeps while a person is on a break. */
export type ClockBreak = {
  /** The session the break ended. */
  sessionId: string
  /** When Break was pressed, in ms. */
  startedAtMs: number
  /** The company day the break began on, `YYYY-MM-DD`. */
  day: string
  jobLedgerId: string | null
  bidId: string | null
  /** The session's note, which is the plan typed at clock in. Back to work carries it on. */
  notes: string
  /** The job or bid in words, for the Back to work press. Empty when the bar could not name it. */
  about: string
}

export const BREAK_LABEL = 'Break'
export const BREAK_TITLE = 'Stop the clock for a break. No window opens. Back to work starts it again on the same job or bid.'
export const BREAK_BUSY_LABEL = 'Stopping…'
export const BACK_TO_WORK_LABEL = 'Back to work'
export const BACK_TO_WORK_BUSY_LABEL = 'Starting…'
export const BREAK_CLOCK_IN_LABEL = 'Clock In…'
export const BREAK_CLOCK_IN_TITLE = 'Clock in on a different job or bid'
export const BREAK_DONE_LABEL = 'Done for the day'
export const BREAK_DONE_TITLE = 'End the break without clocking in again'

/** The key the break in hand is kept under, by person, as the last job or bid is. */
export const clockBreakStorageKey = (userId: string): string => `clock_break_${userId}`

/** Break is offered wherever Clock Out is: a session is open and the person clocks by hand. */
export function breakOffered(input: { sessionOpen: boolean; salaried: boolean }): boolean {
  return input.sessionOpen && !input.salaried
}

/**
 * What the Break press sends as its clock out: the session's own job or bid, so the press changes nothing about the
 * session but its end. It sends no words. The server's clock out keeps the session's own note when it is sent none,
 * so a note the office changed while she was on the clock is not written over by this device's older copy.
 */
export function breakClockOut(session: BreakSession): { jobLedgerId: string | null; bidId: string | null; notes: string } {
  return { jobLedgerId: session.job_ledger_id, bidId: session.bid_id, notes: '' }
}

/** The break to remember on this device once the clock out is sent. */
export function breakStarted(session: BreakSession, pressedAtMs: number, about: string): ClockBreak {
  return {
    sessionId: session.id,
    startedAtMs: pressedAtMs,
    day: denverCalendarDayKey(pressedAtMs),
    jobLedgerId: session.job_ledger_id,
    bidId: session.bid_id,
    notes: session.notes.trim(),
    about: about.trim(),
  }
}

/** What the Back to work press sends as its clock in: the job or bid and the note the break left. */
export function backToWorkClockIn(brk: ClockBreak): { jobLedgerId: string | null; bidId: string | null; notes: string; travel: null } {
  return { jobLedgerId: brk.jobLedgerId, bidId: brk.bidId, notes: brk.notes, travel: null }
}

/**
 * The break still in hand, or null when it is over and the bar goes back to plain Clock In.
 *
 * A break is over when a session is open again (she came back, or the office or another device clocked her in), or
 * when the company's day has turned over since Break was pressed.
 */
export function breakInHand(stored: ClockBreak | null, now: { sessionOpen: boolean; nowMs: number }): ClockBreak | null {
  if (!stored) return null
  if (now.sessionOpen) return null
  if (stored.day !== denverCalendarDayKey(now.nowMs)) return null
  return stored
}

const str = (v: unknown): string | null => (typeof v === 'string' ? v : null)

/** Read what the device kept. Anything that is not a whole break reads as none. */
export function parseStoredBreak(raw: string | null | undefined): ClockBreak | null {
  if (!raw) return null
  let o: unknown
  try {
    o = JSON.parse(raw)
  } catch {
    return null
  }
  if (!o || typeof o !== 'object') return null
  const r = o as Record<string, unknown>
  const sessionId = str(r.sessionId)
  const day = str(r.day)
  const startedAtMs = typeof r.startedAtMs === 'number' && Number.isFinite(r.startedAtMs) ? r.startedAtMs : null
  if (!sessionId || !day || startedAtMs == null) return null
  return {
    sessionId,
    startedAtMs,
    day,
    jobLedgerId: str(r.jobLedgerId),
    bidId: str(r.bidId),
    notes: str(r.notes) ?? '',
    about: str(r.about) ?? '',
  }
}

/** The Back to work press, naming the job or bid it goes back to when the bar knows it. */
export function backToWorkLabel(brk: ClockBreak): string {
  return brk.about ? `${BACK_TO_WORK_LABEL} · ${brk.about}` : BACK_TO_WORK_LABEL
}

/** A length on the clock, `0:14:05`, in the bar's own form with the hours unpadded. */
export function breakElapsed(startedAtMs: number, nowMs: number): string {
  const total = Math.max(0, Math.floor((nowMs - startedAtMs) / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

/** The bar's line while on a break, with its two values marked: when it began and how long it has run. */
export function onBreakLine(brk: ClockBreak, nowMs: number): string {
  return `On a break since ${val('since', formatDenverTimeOnly(brk.startedAtMs))} · ${val('length', breakElapsed(brk.startedAtMs, nowMs))} · not on the clock`
}

/** The message after Break lands, so a press with no window still answers. */
export const BREAK_STARTED_TOAST = 'On a break. The clock is stopped.'
/** The message after Back to work lands. */
export const BACK_TO_WORK_TOAST = 'Back on the clock.'
