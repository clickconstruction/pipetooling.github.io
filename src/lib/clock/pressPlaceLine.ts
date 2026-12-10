/**
 * What a row of People → Hours says of where its clock in was pressed (punch list #504, PR 3): one green word
 * when the press was on the lot, an amber line when it was away from the job, and nothing more.
 *
 * The measure is `pressPlace.ts`. This file says which point a session is measured against, which sessions are
 * worth a read of that point, and the words the row draws. Pure: the reads are in `pressPlaceLineIo.ts`.
 *
 * The rules, each one of the owner's answers of 2026-12-10:
 * - A place guessed from the network is never measured, so it draws nothing.
 * - A job with no point is not measured.
 * - A bid is measured against its address, the office job against the office, and a press on no job never.
 * - Clock in alone is measured. Clock out is never flagged. I'm here only says when the lot was reached.
 * - The line is for the people who approve hours, never for the person on their own row.
 */
import type { LatLng } from '../jobTravelEstimate'
import { normalizeAddressForGeocodeKey } from '../map/normalizeAddressForGeocode'
import { sentenceParts, val } from '../valuesInPlace'
import { formatDenverTimeOnly } from '../../utils/dateUtils'
import { accuracyMetersOf, pressAwaySaidWords } from './pressAwayAsk'
import { pressAgainstJob, pressPlaceWords, type PressPlace, type PressPlaceTone } from './pressPlace'

/** What the line reads of a session. A `ClockSessionRow` read with `CLOCK_SESSION_HOURS_SELECT` fits. */
export type PressLineSession = {
  id: string
  user_id: string
  job_ledger_id: string | null
  bid_id: string | null
  clock_in_lat: number | null
  clock_in_lng: number | null
  clock_in_location_source: string | null
  clock_in_accuracy_m?: number | null
  clock_in_away_answer?: string | null
  travel_started_at?: string | null
  arrived_at?: string | null
  arrived_lat?: number | null
  arrived_lng?: number | null
  arrived_location_source?: string | null
  arrived_accuracy_m?: number | null
  jobs_ledger: { job_address?: string | null } | null
  bids: { address?: string | null } | null
}

/** The point a session's press is measured against: the office, or the saved point of an address. */
export type PressLineAgainst = { kind: 'office' } | { kind: 'address'; key: string }

function addressKey(address: string | null | undefined): PressLineAgainst | null {
  const key = normalizeAddressForGeocodeKey(address ?? '')
  return key.length >= 3 ? { kind: 'address', key } : null
}

/** Which point the session is measured against, or null when there is none: no job, or a job with no address. */
export function pressLineAgainst(s: PressLineSession, officeJobId: string | null): PressLineAgainst | null {
  if (s.job_ledger_id) {
    // The office job is measured against the office, not against whatever address its ledger row carries.
    if (officeJobId && s.job_ledger_id === officeJobId) return { kind: 'office' }
    return addressKey(s.jobs_ledger?.job_address)
  }
  if (s.bid_id) return addressKey(s.bids?.address)
  return null
}

/** True when the clock in carries a place read from the phone itself. Only such a press is ever measured. */
export function pressHasOwnPlace(s: PressLineSession): boolean {
  return s.clock_in_location_source === 'gps' && Number.isFinite(Number(s.clock_in_lat ?? NaN)) && Number.isFinite(Number(s.clock_in_lng ?? NaN))
}

/** The line is for whoever approves the hours, never for the person on their own row (call 7). */
export function pressLineIsFor(viewerId: string | null | undefined, s: Pick<PressLineSession, 'user_id'>): boolean {
  return !!viewerId && s.user_id !== viewerId
}

/** The address keys whose saved points the rows on screen need, each once, in a steady order. */
export function pressLineAddressKeys(sessions: readonly PressLineSession[], officeJobId: string | null): string[] {
  const keys = new Set<string>()
  for (const s of sessions) {
    if (!pressHasOwnPlace(s)) continue
    const against = pressLineAgainst(s, officeJobId)
    if (against?.kind === 'address') keys.add(against.key)
  }
  return [...keys].sort()
}

/** What a row draws: the tone, the words with the distance marked as a value, what the person said, and what came next. */
export type PressLine = {
  tone: PressPlaceTone
  words: string
  /** *said: at the supply house*. Only on an amber line, and null when the person closed the question. */
  said: string | null
  /** *pressed On my way at 10:42 AM*, or *on the lot at 10:55 AM*. Only on an amber line. */
  next: string | null
}

const msOf = (iso: string | null | undefined): number | null => {
  const ms = iso ? Date.parse(iso) : NaN
  return Number.isFinite(ms) ? ms : null
}

/** True when **I'm here** was pressed with a place and that place measures on the lot. Pressed anywhere else, false. */
export function pressArrivedOnLot(s: PressLineSession, jobPoint: LatLng | null | undefined, offLotMiles: number): boolean {
  if (msOf(s.arrived_at) == null || s.arrived_lat == null || s.arrived_lng == null || !jobPoint) return false
  const there = pressAgainstJob(
    { lat: Number(s.arrived_lat), lng: Number(s.arrived_lng), source: s.arrived_location_source, accuracyMeters: accuracyMetersOf(s.arrived_accuracy_m) },
    jobPoint,
    offLotMiles,
  )
  return there.kind === 'on_lot'
}

function nextWords(s: PressLineSession, jobPoint: LatLng | null, offLotMiles: number): string | null {
  const arrivedMs = msOf(s.arrived_at)
  // I'm here only says when the lot was reached (call 5). Pressed anywhere else, it says nothing.
  if (arrivedMs != null && pressArrivedOnLot(s, jobPoint, offLotMiles)) return `on the lot at ${val('time', formatDenverTimeOnly(arrivedMs))}`
  const wayMs = msOf(s.travel_started_at)
  if (wayMs != null) return `pressed On my way at ${val('time', formatDenverTimeOnly(wayMs))}`
  return null
}

/**
 * The clock in measured against the job's point, or null when it is not measured: no place of the phone's own,
 * no point to measure against, or a clock in from before the phone's error was kept (v2.9658). Without that
 * error nobody can say how sure the place is, so an older clock in draws its pins as it always has, and no word.
 */
export function pressLinePlace(s: PressLineSession, jobPoint: LatLng | null | undefined, offLotMiles: number): PressPlace | null {
  if (!pressHasOwnPlace(s) || !jobPoint) return null
  const accuracyMeters = accuracyMetersOf(s.clock_in_accuracy_m)
  if (accuracyMeters == null) return null
  return pressAgainstJob({ lat: Number(s.clock_in_lat), lng: Number(s.clock_in_lng), source: s.clock_in_location_source, accuracyMeters }, jobPoint, offLotMiles)
}

/**
 * The line of one session, or null when the row says nothing (`pressLinePlace`). *place not sure* is drawn when
 * the phone gave its own place and its own error was wider than the lot's reach.
 */
export function pressLine(s: PressLineSession, jobPoint: LatLng | null | undefined, offLotMiles: number): PressLine | null {
  const place = pressLinePlace(s, jobPoint, offLotMiles)
  const said = place ? pressPlaceWords(place) : null
  if (!said) return null
  if (said.tone !== 'away') return { tone: said.tone, words: said.words, said: null, next: null }
  return { tone: 'away', words: said.words, said: pressAwaySaidWords(s.clock_in_away_answer), next: nextWords(s, jobPoint ?? null, offLotMiles) }
}

/** The pieces of the line in reading order, each still carrying its value marks. */
export function pressLinePieces(line: PressLine): string[] {
  return [line.words, line.said, line.next].filter((p): p is string => !!p)
}

export const PRESS_LINE_JOINER = ' · '

/** *4 mi away*: an amber line in a few words, for a row with no room for the line. Null for any other line. */
export function pressLineAwayShort(line: PressLine): string | null {
  if (line.tone !== 'away') return null
  for (const part of sentenceParts(line.words)) if (typeof part !== 'string' && part.kind === 'miles') return `${part.text} away`
  return null
}

/** The facts a set of rows is measured with: the Settings number, the office job and the office's own point. */
export type PressLineSetup = { offLotMiles: number; officeJobId: string | null; officePoint: LatLng | null }

/**
 * Every line of the rows on screen, by session id. `points` holds the saved point of each address key.
 * A row the viewer may not read a line on is left out, and so is a row that says nothing.
 */
export function pressLines(
  sessions: readonly PressLineSession[],
  viewerId: string | null | undefined,
  setup: PressLineSetup,
  points: ReadonlyMap<string, LatLng>,
): Map<string, PressLine> {
  const out = new Map<string, PressLine>()
  for (const s of sessions) {
    if (!pressLineIsFor(viewerId, s) || !pressHasOwnPlace(s)) continue
    const against = pressLineAgainst(s, setup.officeJobId)
    if (!against) continue
    const jobPoint = against.kind === 'office' ? setup.officePoint : points.get(against.key)
    const line = pressLine(s, jobPoint, setup.offLotMiles)
    if (line) out.set(s.id, line)
  }
  return out
}

/** What the **Call** press on an amber line is named for a screen reader. */
export function pressLineCallName(personName: string | null | undefined): string {
  const name = (personName ?? '').trim()
  return name ? `Call ${name}` : 'Call this person'
}
