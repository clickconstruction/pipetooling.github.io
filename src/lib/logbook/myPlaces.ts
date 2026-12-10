/**
 * *Where the app knows I was* on My logbook (punch list #504, PR 4): every clock press of the signed-in person,
 * with the place it kept or the plain fact that it kept none. The owner's rule is that nothing is kept about a
 * person that the person cannot read, so this list is for everyone, about themselves alone.
 *
 * A session makes up to four presses: clock in, **On my way**, **I'm here** and clock out. Clock in, I'm here and
 * clock out can each keep a place. On my way keeps a time and no place. A clock in reads the same measure the
 * people who approve hours read (`pressLinePlace`), so the person sees the words said about them.
 *
 * Pure: the reads are in `myPlacesIo.ts`.
 */
import type { LatLng } from '../jobTravelEstimate'
import { val } from '../valuesInPlace'
import { formatDenverTimeOnly, formatWorkDateYmdWeekdayShortFriendly, ymdAddDays } from '../../utils/dateUtils'
import { pressAwaySaidWords } from '../clock/pressAwayAsk'
import { pressMilesShort } from '../clock/pressPlace'
import { pressArrivedOnLot, pressLineAgainst, pressLinePlace, type PressLineSession, type PressLineSetup } from '../clock/pressPlaceLine'

/** What the list reads of a session: the line's columns, plus the day, the times, the clock out's place and the job's name. */
export type MyPlaceSession = PressLineSession & {
  work_date: string
  clocked_in_at: string
  clocked_out_at: string | null
  clock_out_lat: number | null
  clock_out_lng: number | null
  clock_out_location_source: string | null
  jobs_ledger: { job_name?: string | null; job_address?: string | null } | null
  bids: { project_name?: string | null; address?: string | null } | null
}

export type MyPlacePress = 'clock_in' | 'on_my_way' | 'arrived' | 'clock_out'

export type MyPlaceEntry = {
  key: string
  press: MyPlacePress
  atMs: number
  /** The press's time in the company's time zone. */
  time: string
  /** What the press kept, with its values marked. */
  words: string
  /** *you said: at the supply house*, on a clock in away from the job that was answered. */
  said: string | null
  /** The place the press kept, for its Map link. Null when it kept none. */
  place: LatLng | null
}

export type MyPlaceDay = { ymd: string; label: string; entries: MyPlaceEntry[] }

/** The first read's days, and how many more each press of the button adds. */
export const MY_PLACES_FIRST_DAYS = 14
export const MY_PLACES_MORE_DAYS = 30

export const MY_PLACES_TITLE = 'Where the app knows I was'
export const MY_PLACES_RULE = 'A place is kept only when you press. Nobody is followed between presses.'
export const MY_PLACES_WHO = 'Only you read this list. The people who approve your hours see the place of a clock press on People, Hours.'
export const MY_PLACES_MAP = 'Map'

const msOf = (iso: string | null | undefined): number | null => {
  const ms = iso ? Date.parse(iso) : NaN
  return Number.isFinite(ms) ? ms : null
}

function placeOf(lat: unknown, lng: unknown): LatLng | null {
  if (lat == null || lng == null) return null
  const a = Number(lat)
  const b = Number(lng)
  return Number.isFinite(a) && Number.isFinite(b) ? { lat: a, lng: b } : null
}

/** What a press kept when it is not measured against a job: the phone's place, a rough one, or none. */
function keptWords(place: LatLng | null, source: string | null | undefined): string {
  if (!place) return 'no place kept'
  return source === 'gps' ? 'place kept from the phone' : 'a rough place kept, guessed from the network'
}

/** The job's name as the person knows it, or null on no job. */
function jobName(s: MyPlaceSession, against: ReturnType<typeof pressLineAgainst>): string | null {
  if (against?.kind === 'office') return 'the office'
  const name = (s.job_ledger_id ? s.jobs_ledger?.job_name : s.bids?.project_name)?.trim()
  return name || (s.job_ledger_id ? 'the job' : s.bid_id ? 'the bid' : null)
}

function clockInWords(s: MyPlaceSession, jobPoint: LatLng | null, job: string | null, offLotMiles: number): { words: string; said: string | null } {
  const place = placeOf(s.clock_in_lat, s.clock_in_lng)
  const measured = job ? pressLinePlace(s, jobPoint, offLotMiles) : null
  if (measured?.kind === 'on_lot' && job) return { words: `clocked in ${val('place', 'on the lot')} at ${val('job', job)}`, said: null }
  if (measured?.kind === 'away' && job) {
    const said = pressAwaySaidWords(s.clock_in_away_answer)
    return { words: `clocked in ${val('miles', pressMilesShort(measured.miles))} from ${val('job', job)}`, said: said ? `you ${said}` : null }
  }
  return { words: `clocked in, ${keptWords(place, s.clock_in_location_source)}`, said: null }
}

/** The address key or the office a session is measured against, with the point the setup and the read hold for it. */
function pointFor(s: MyPlaceSession, setup: PressLineSetup, points: ReadonlyMap<string, LatLng>) {
  const against = pressLineAgainst(s, setup.officeJobId)
  const point = !against ? null : against.kind === 'office' ? setup.officePoint : (points.get(against.key) ?? null)
  return { against, point }
}

/** The presses of one session, in the order they were made. */
export function myPlaceEntries(s: MyPlaceSession, setup: PressLineSetup, points: ReadonlyMap<string, LatLng>): MyPlaceEntry[] {
  const { against, point } = pointFor(s, setup, points)
  const job = jobName(s, against)
  const out: MyPlaceEntry[] = []
  const add = (press: MyPlacePress, atMs: number | null, words: string, place: LatLng | null, said: string | null = null) => {
    if (atMs == null) return
    out.push({ key: `${s.id}:${press}`, press, atMs, time: formatDenverTimeOnly(atMs), words, said, place })
  }

  const inWords = clockInWords(s, point, job, setup.offLotMiles)
  add('clock_in', msOf(s.clocked_in_at), inWords.words, placeOf(s.clock_in_lat, s.clock_in_lng), inWords.said)

  add('on_my_way', msOf(s.travel_started_at), `pressed ${val('press', 'On my way')}, a time and no place`, null)

  const arrived = placeOf(s.arrived_lat, s.arrived_lng)
  const onLot = !!job && pressArrivedOnLot(s, point, setup.offLotMiles)
  add(
    'arrived',
    msOf(s.arrived_at),
    onLot && job
      ? `pressed ${val('press', 'I’m here')} ${val('place', 'on the lot')} at ${val('job', job)}`
      : `pressed ${val('press', 'I’m here')}, ${keptWords(arrived, s.arrived_location_source)}`,
    arrived,
  )

  // Clock out is never measured or flagged (the owner's call 5). It says only what it kept.
  const out_ = placeOf(s.clock_out_lat, s.clock_out_lng)
  add('clock_out', msOf(s.clocked_out_at), `clocked out, ${keptWords(out_, s.clock_out_location_source)}`, out_)

  return out.sort((a, b) => a.atMs - b.atMs)
}

/** The address keys the sessions' saved points are read by, each once. */
export function myPlaceAddressKeys(sessions: readonly MyPlaceSession[], officeJobId: string | null): string[] {
  const keys = new Set<string>()
  for (const s of sessions) {
    const against = pressLineAgainst(s, officeJobId)
    if (against?.kind === 'address') keys.add(against.key)
  }
  return [...keys].sort()
}

/** The days, newest first, each with its presses in the order they were made. A day with no press is not listed. */
export function myPlaceDays(sessions: readonly MyPlaceSession[], setup: PressLineSetup, points: ReadonlyMap<string, LatLng>, todayYmd: string): MyPlaceDay[] {
  const byDay = new Map<string, MyPlaceEntry[]>()
  for (const s of sessions) {
    const entries = myPlaceEntries(s, setup, points)
    if (entries.length === 0) continue
    const day = byDay.get(s.work_date) ?? []
    day.push(...entries)
    byDay.set(s.work_date, day)
  }
  return [...byDay.entries()]
    .sort(([a], [b]) => (a < b ? 1 : a > b ? -1 : 0))
    .map(([ymd, entries]) => ({
      ymd,
      label: ymd === todayYmd ? 'Today' : formatWorkDateYmdWeekdayShortFriendly(ymd),
      entries: entries.sort((a, b) => a.atMs - b.atMs),
    }))
}

/** The first day of a read that covers `days` days ending today. */
export function myPlacesFromYmd(todayYmd: string, days: number): string {
  return ymdAddDays(todayYmd, -(Math.max(1, Math.floor(days)) - 1))
}

/** *3 places kept in the last 14 days, each from a press of yours.* The count is of places, not of presses. */
export function myPlacesSummary(days: readonly MyPlaceDay[], span: number): string {
  let places = 0
  for (const d of days) for (const e of d.entries) if (e.place) places += 1
  const count = val('count', places.toLocaleString('en-US'))
  const window = `the last ${val('days', String(span))} days`
  if (places === 0) return `${count} places kept in ${window}.`
  return `${count} ${places === 1 ? 'place' : 'places'} kept in ${window}, each from a press of yours.`
}

/** True when the read already reaches the person's first clock press, so there is nothing earlier to show. */
export function myPlacesReachTheStart(fromYmd: string, firstYmd: string | null): boolean {
  return !firstYmd || fromYmd <= firstYmd
}

export function myPlacesMoreLabel(): string {
  return `Show ${MY_PLACES_MORE_DAYS} earlier days`
}

/** *That is every press since Mon, Mar 2.* Said once the read reaches the first one. */
export function myPlacesStartWords(firstYmd: string | null): string {
  if (!firstYmd) return 'You have no clock press yet.'
  return `That is every clock press since ${val('date', formatWorkDateYmdWeekdayShortFriendly(firstYmd))}.`
}
