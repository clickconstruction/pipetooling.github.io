import { formatDenverTimeOnly } from '../../utils/dateUtils'
import { OUTBOX_KIND_WORDS, WAITING_WORDS, needsAPerson, type FormatTime, type OutboxPress } from './outbox'
import { pressIdOfSession } from './pendingSession'

/**
 * The words beside the clock (punch list #163 PR 2): the newest clock press that went through
 * the queue today, in the strip's colour. The green line stands only while its press is still the clock's newest
 * (`clockMovedOn`). Pure; the component is `components/clock/ClockPressLine.tsx`.
 */

export interface ClockPressLineWords {
  tone: 'amber' | 'green' | 'red'
  text: string
  /** Offer Fix: the press needs a person. */
  fix: boolean
  pressId: string
}

/** The newest clock press (in or out) by its order; null when none. */
export function newestClockPress(presses: readonly OutboxPress[]): OutboxPress | null {
  let newest: OutboxPress | null = null
  for (const p of presses) {
    if (p.kind !== 'clock-in' && p.kind !== 'clock-out') continue
    if (!newest || p.seq > newest.seq) newest = p
  }
  return newest
}

/**
 * The clock as its last read drew it (punch list #473, call W5): the open session, and today's session that was
 * closed last. Left out while no read has landed, and the line then stands as the queue alone knows it.
 */
export interface ClockAsRead {
  /** The open session's id, or null when the person is off the clock. */
  openSessionId: string | null
  /** Today's session with the latest clock out, or null with none. */
  lastClosed: { id: string; at: number } | null
}

/**
 * True once the clock has moved on from a press that landed (punch list #473, call W5), so its green line would
 * speak for a press that is no longer the newest. A clock in: the person is off the clock, or on it in a session
 * this press did not start. A clock out: the person is on the clock again in a session this press did not close,
 * or another session was closed after the press. A press from another phone, or the office's, never passes through
 * this phone's queue, so the queue alone cannot know.
 */
export function clockMovedOn(p: OutboxPress, clock: ClockAsRead): boolean {
  if (p.kind === 'clock-in') {
    if (clock.openSessionId === null) return true
    const started = (p.result as { session_id?: unknown } | null)?.session_id
    // An open session still drawn from the press itself is this press's.
    if (pressIdOfSession(clock.openSessionId) === p.id) return false
    return typeof started === 'string' && started !== '' && started !== clock.openSessionId
  }
  if (p.kind !== 'clock-out') return false
  const payload = p.payload as { sessionId?: string | null; sessionPressId?: string | null }
  const closedHere = (id: string) => id === payload.sessionId || (payload.sessionPressId != null && pressIdOfSession(id) === payload.sessionPressId)
  // The session this press closed can still be drawn open for a moment after it lands.
  if (clock.openSessionId !== null) return !closedHere(clock.openSessionId)
  return Boolean(payload.sessionId) && clock.lastClosed != null && !closedHere(clock.lastClosed.id) && clock.lastClosed.at > p.pressedAt
}

export function clockPressLineWords(presses: readonly OutboxPress[], now: number, formatTime: FormatTime = formatDenverTimeOnly, clock?: ClockAsRead | 'reading' | null): ClockPressLineWords | null {
  const p = newestClockPress(presses)
  if (!p) return null
  const name = OUTBOX_KIND_WORDS[p.kind]
  const pressed = formatTime(p.pressedAt)
  if (needsAPerson(p, now)) {
    return { tone: 'red', text: `${name} ${pressed} · could not be sent`, fix: true, pressId: p.id }
  }
  if (p.state === 'sent') {
    // The green line leaves once a later press has gone through or the person is off the clock (#473, call W5).
    // While the clock's first read is on its way the line waits for it, so a line that is about to leave is never drawn.
    if (clock === 'reading' || (clock && clockMovedOn(p, clock))) return null
    return { tone: 'green', text: `${name} ${pressed} · sent ${formatTime(p.sentAt ?? now)} ✓`, fix: false, pressId: p.id }
  }
  if (p.state === 'sending') {
    return { tone: 'amber', text: `${name} pressed at ${pressed} · sending…`, fix: false, pressId: p.id }
  }
  return { tone: 'amber', text: `${name} pressed at ${pressed} · ${WAITING_WORDS}`, fix: false, pressId: p.id }
}

/** The clock as read, from the open session and today's sessions as the clock button holds them. */
export function clockAsReadOf(openSessionId: string | null, today: ReadonlyArray<{ id: string; clocked_out_at: string | null }>): ClockAsRead {
  let lastClosed: ClockAsRead['lastClosed'] = null
  for (const s of today) {
    const at = s.clocked_out_at ? Date.parse(s.clocked_out_at) : NaN
    if (Number.isFinite(at) && (!lastClosed || at > lastClosed.at)) lastClosed = { id: s.id, at }
  }
  return { openSessionId, lastClosed }
}
