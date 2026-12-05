import { formatDenverTimeOnly } from '../../utils/dateUtils'
import { val } from '../valuesInPlace'

/**
 * The gap line (punch list #473, step 2). A break is a clock out and a clock in, so nothing is stored for it: it is
 * the gap between two sessions of one person's day. This kernel answers those gaps and writes the one line Hours and
 * My time draw for each, *off the clock 12:00 PM to 12:30 PM · 30 min*.
 *
 * The line never says *break*. The app does not know why a person was off the clock, so a lunch and a walk to the
 * truck read the same. A change of focus closes one session and opens the next in the same moment, so it leaves no gap.
 */

/** A gap shorter than this is not drawn: a change of focus, or two presses a few seconds apart. */
export const GAP_MIN_MS = 60_000

/** What the kernel reads of a session. A row of `clock_sessions` fits as it is. */
export type GapSession = {
  id: string
  user_id: string
  work_date: string
  clocked_in_at: string
  clocked_out_at: string | null
  /** A quick add is minutes a person typed, not a punch, so it has no place in the day's line. */
  quick_add_minutes?: number | null
  /** A rejected session is not time on the clock. */
  rejected_at?: string | null
}

export type SessionGap = {
  /** The session the person clocked out of. */
  earlierId: string
  /** The session the person clocked in to next. The line is drawn beside this one. */
  laterId: string
  startMs: number
  endMs: number
}

const ms = (iso: string | null): number | null => {
  if (!iso) return null
  const t = Date.parse(iso)
  return Number.isFinite(t) ? t : null
}

/**
 * The gaps of a minute or more between two sessions of one person's day. Sessions that overlap leave none: the gap
 * is measured from the latest clock out so far. An open session ends nothing, so no gap follows it.
 */
export function sessionGaps(sessions: readonly GapSession[]): SessionGap[] {
  const days = new Map<string, { id: string; inMs: number; outMs: number | null }[]>()
  for (const s of sessions) {
    if (s.quick_add_minutes != null || s.rejected_at) continue
    const inMs = ms(s.clocked_in_at)
    if (inMs == null) continue
    const key = `${s.user_id}|${s.work_date}`
    const day = days.get(key)
    const row = { id: s.id, inMs, outMs: ms(s.clocked_out_at) }
    if (day) day.push(row)
    else days.set(key, [row])
  }

  const gaps: SessionGap[] = []
  for (const day of days.values()) {
    day.sort((a, b) => a.inMs - b.inMs || a.id.localeCompare(b.id))
    let latest: { id: string; outMs: number } | null = null
    let open = false
    for (const s of day) {
      if (!open && latest && s.inMs - latest.outMs >= GAP_MIN_MS) {
        gaps.push({ earlierId: latest.id, laterId: s.id, startMs: latest.outMs, endMs: s.inMs })
      }
      if (s.outMs == null) open = true
      else if (!latest || s.outMs > latest.outMs) latest = { id: s.id, outMs: s.outMs }
    }
  }
  return gaps.sort((a, b) => a.startMs - b.startMs || a.laterId.localeCompare(b.laterId))
}

/** A gap's length in the words a person says: *30 min*, *1 hr*, *1 hr 5 min*. */
export function gapLengthWords(lengthMs: number): string {
  const minutes = Math.max(1, Math.round(lengthMs / 60_000))
  const hr = Math.floor(minutes / 60)
  const min = minutes % 60
  if (hr === 0) return `${min} min`
  return min === 0 ? `${hr} hr` : `${hr} hr ${min} min`
}

export const GAP_SHORT_WORDS = 'off the clock, under a minute'

/**
 * The minutes between a gap's two times as the line writes them (finding 893). Each time drops its seconds, so the
 * length is counted between the two clock minutes and not rounded from the seconds: a gap from 11:33:57 to 11:35:27
 * reads *11:33 PM to 11:35 PM*, and its length is 2 min, never the 1 min its 90 seconds round to.
 */
export function gapClockMinutes(gap: { startMs: number; endMs: number }): number {
  return Math.floor(gap.endMs / 60_000) - Math.floor(gap.startMs / 60_000)
}

export type GapValueKind = 'from' | 'to' | 'length'

/**
 * The line, its three values marked for `ValueSentence`: *off the clock 12:00 PM to 12:30 PM · 30 min*. `who`
 * leads it with the person's name, for a list of several people where the line does not sit between its two sessions.
 */
export function gapLine(gap: { startMs: number; endMs: number }, who?: string): string {
  const lead = who?.trim() ? `${who.trim()}, ` : ''
  // The day editor draws a strip for a gap of seconds too. It gets no times: both would read the same minute.
  if (gap.endMs - gap.startMs < GAP_MIN_MS) return `${lead}${GAP_SHORT_WORDS}`
  return `${lead}off the clock ${val('from', formatDenverTimeOnly(gap.startMs))} to ${val('to', formatDenverTimeOnly(gap.endMs))} · ${val('length', gapLengthWords(gapClockMinutes(gap) * 60_000))}`
}

/** Where a list draws a gap's line: beside the later session, on the side that faces the earlier one. */
export type GapPlace = {
  gap: SessionGap
  side: 'above' | 'below'
  /** The earlier session is the very next row on that side, so the line sits between its two sessions. */
  between: boolean
}

/**
 * The lines of one list, by the id of the row each sits beside. `shown` is the list in the order it is drawn, and
 * `among` is every session the gaps are measured in, since Hours draws a day's sessions in lists by status and the
 * session before a gap can sit in another list. The app's lists run newest first, so the earlier session is under
 * the later one and the line goes below it. Where the earlier session is drawn first, the line goes above.
 * A list sorted another way (by length) asks for none. In a list of several people another person's row can sit
 * between the two sessions, or the earlier one can sit in another list: `between` says the line is not between its
 * two sessions, and the list then leads the line with the person's name.
 */
export function gapPlaces(shown: readonly GapSession[], among: readonly GapSession[] = shown): Map<string, GapPlace> {
  const places = new Map<string, GapPlace>()
  const at = new Map(shown.map((s, i) => [s.id, i] as const))
  for (const gap of sessionGaps(among)) {
    const later = at.get(gap.laterId)
    if (later == null) continue
    const earlier = at.get(gap.earlierId)
    const side = earlier != null && earlier < later ? 'above' : 'below'
    places.set(gap.laterId, { gap, side, between: earlier === (side === 'above' ? later - 1 : later + 1) })
  }
  return places
}
