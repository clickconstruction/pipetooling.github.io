/**
 * Permits, the research note on the card (punch list #464, step 4): the words the browser alone says about
 * a note a robot wrote. The note's own facts and the run's count are `researchNote.ts`'s, which the edge
 * runs too. This file holds what only a screen needs: when the note was read, the line under the run's
 * count, and which permits a deck still has to ask for.
 * Pure: no React, no Supabase, no browser.
 */
import { APP_CALENDAR_TZ, calendarYmdInAppTzFromIso } from '../../utils/dateUtils'
import { val } from '../valuesInPlace'
import { shortDay } from './permitResearch'
import { runWords, type RunRow } from './researchNote'

/** *6:12 AM* in the company's zone. Empty when the time cannot be read. */
function clockWords(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: APP_CALENDAR_TZ })
}

/** What the violet chip starts with. */
export const NOTE_CHIP_HEAD = 'Read by a robot'

/**
 * The violet chip beside the band's: *Read by a robot, 6:12 AM* for a note of today, and the day for an
 * older one, *Read by a robot, Dec 6*. A permit that left the bands keeps its last note, so the day matters.
 */
export function noteChipWords(readAt: string, todayYmd: string): string {
  const day = calendarYmdInAppTzFromIso(readAt)
  if (day === '') return NOTE_CHIP_HEAD
  return `${NOTE_CHIP_HEAD}, ${day === todayYmd ? clockWords(readAt) : shortDay(day, todayYmd)}`
}

/** What the last row of a note's list is called. */
export const COULD_NOT_FIND_LABEL = 'Could not find'

/** The last row's words: each thing the run looked for, a short sentence each. Null when it found everything. */
export function couldNotFindWords(couldNotFind: readonly string[]): string | null {
  const words = couldNotFind.map((w) => w.trim()).filter((w) => w !== '')
  return words.length === 0 ? null : words.join(' ')
}

/**
 * What the run did at the county (`lotsAhead.ts`): *38 lots read at the county. 402 lots wait.* A run
 * the county could not answer every time says *38 of 40*. Nothing for a run that asked for no lot and
 * leaves none waiting, which is every run kept before the lots were read ahead.
 */
export function lotsWords(run: Pick<RunRow, 'lots_asked' | 'lots_found' | 'lots_waiting'>): string {
  const count = (n: unknown): number => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.floor(n) : 0)
  const asked = count(run.lots_asked)
  const found = Math.min(count(run.lots_found), asked)
  const waiting = count(run.lots_waiting)
  const out: string[] = []
  if (asked > 0) out.push(`${found === asked ? val('lots_found', String(found)) : `${val('lots_found', String(found))} of ${val('lots_asked', String(asked))}`} ${asked === 1 ? 'lot' : 'lots'} read at the county.`)
  if (waiting > 0) out.push(`${val('lots_waiting', String(waiting))} ${waiting === 1 ? 'lot waits' : 'lots wait'}.`)
  return out.join(' ')
}

/**
 * The count on the page, in two parts: the run's own words with each number marked, and a quiet tail that
 * says what the numbers cover and when. Since v2.9612 the words end with what the run did at the county. The bands' presses over the deck count one city, and a run reads
 * every city, so the tail says so. A run that failed says its reason and has the same tail.
 */
export function runLine(run: RunRow, todayYmd: string): { words: string; tail: string; failed: boolean } {
  const day = calendarYmdInAppTzFromIso(run.ran_at)
  const clock = clockWords(run.ran_at)
  const when = day === '' ? '' : day === todayYmd ? `today at ${clock}` : `${shortDay(day, todayYmd)} at ${clock}`
  const failed = run.error != null
  const lots = failed ? '' : lotsWords(run)
  const words = failed ? `${runWords(run).replace(/[.\s]+$/, '')}.` : [runWords(run), lots].filter(Boolean).join(' ')
  return { words, tail: when === '' ? 'Every city.' : `Every city, ${when}.`, failed }
}

/** The permits of a deck whose note was never asked for, in the deck's order, each once. */
export function noteIdsToAsk(deckIds: readonly string[], asked: ReadonlySet<string>): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  for (const id of deckIds) {
    if (asked.has(id) || seen.has(id)) continue
    seen.add(id)
    out.push(id)
  }
  return out
}

/** Whether every permit of a deck has had its note asked for, so the card can draw without a line arriving late. */
export function notesAsked(deckIds: readonly string[], asked: ReadonlySet<string>): boolean {
  return deckIds.every((id) => asked.has(id))
}
