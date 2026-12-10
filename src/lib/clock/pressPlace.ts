/**
 * Where a clock press was, against the job (punch list #504, PR 1). A clock in keeps the phone's place, and
 * until now nothing measured it against the job, so a clock in from the supply house read as on site. This
 * says of one press: on the lot, or how far away, or that it cannot tell.
 *
 * It cannot tell in three ways, and each reads differently on a screen:
 *   - the press kept no place (an imported row, a typed one, a phone that would not say),
 *   - the job has no point (its address was never looked up),
 *   - the place is kept but is not sure enough to hold against a quarter mile: a place guessed from the
 *     network is good to a town, and a place whose own error is wider than the lot's reach proves nothing.
 *
 * Only a press is measured. Nothing here follows a person between presses, and nothing here reads the
 * database: the place, the job's point and the Settings number come in, and words come out.
 *
 * Also here: the Settings number itself (`clock_off_lot_miles_v1` on `app_settings`, `value_num`), by the
 * same rule as `trips/tripFarMiles.ts`. No row, or a number out of range, reads the default.
 */
import { haversineMeters, type LatLng } from '../jobTravelEstimate'
import { val } from '../valuesInPlace'

const METERS_PER_MILE = 1609.344

// ---------- The Settings number ----------

export const OFF_LOT_MILES_KEY = 'clock_off_lot_miles_v1'

/** How far from the job's point a press still counts as on the lot (the owner's call 2: a quarter mile). */
export const OFF_LOT_MILES_DEFAULT = 0.25

/** The setting's range. Under a tenth of a mile a phone's own error asks people on the lot; past five no press is ever off it. */
export const OFF_LOT_MILES_MIN = 0.1
export const OFF_LOT_MILES_MAX = 5

function milesInRange(v: unknown): number | null {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN
  if (!Number.isFinite(n)) return null
  const hundredths = Math.round(n * 100)
  if (Math.abs(n * 100 - hundredths) > 1e-6) return null
  return hundredths >= OFF_LOT_MILES_MIN * 100 && hundredths <= OFF_LOT_MILES_MAX * 100 ? hundredths / 100 : null
}

/** The distance a stored value means: miles in range to the hundredth, else the default. */
export function offLotMilesOf(value: unknown): number {
  return milesInRange(value) ?? OFF_LOT_MILES_DEFAULT
}

/** What a person typed, as miles: null while it is not a number in range with at most two decimals. */
export function offLotMilesTyped(text: string): number | null {
  return /^\s*(\d+(\.\d{1,2})?|\.\d{1,2})\s*$/.test(text) ? milesInRange(Number(text)) : null
}

function milesWords(miles: number): string {
  return miles === 1 ? '1 mile' : `${miles} miles`
}

/** The folded card's line: *0.25 miles from the job*. */
export function offLotMilesLine(miles: number): string {
  return `${milesWords(miles)} from the job`
}

/** What the saved toast says. */
export function offLotMilesSavedWords(miles: number): string {
  return `Saved. A clock in more than ${milesWords(miles)} from the job is away from the job.`
}

export const OFF_LOT_MILES_LABEL = 'Miles from the job'
export const OFF_LOT_MILES_HELP = `A clock in farther than this from the job’s address is away from the job. The person is asked where they are, and the hours show how far. Pick ${OFF_LOT_MILES_MIN} to ${OFF_LOT_MILES_MAX}.`

// ---------- One press against the job ----------

/**
 * The place a press carries. `source` is the clock's own: `gps` is read from the phone, anything else is
 * guessed from the network. `accuracyMeters` is the phone's own error, when it was kept.
 */
export type PressPoint = { lat: number; lng: number; source?: string | null; accuracyMeters?: number | null }

export type PressPlace =
  /** The press was within reach of the job's point. */
  | { kind: 'on_lot' }
  /** The press was farther than that. `miles` is the straight line, not the drive. */
  | { kind: 'away'; miles: number }
  /** A place is kept, but it is not sure enough to say either way. */
  | { kind: 'unsure' }
  /** The press kept no place. */
  | { kind: 'no_place' }
  /** The job has no point to measure against. */
  | { kind: 'no_job_point' }

function isPoint(p: { lat: number; lng: number } | null | undefined): p is { lat: number; lng: number } {
  return !!p && Number.isFinite(p.lat) && Number.isFinite(p.lng) && p.lat >= -90 && p.lat <= 90 && p.lng >= -180 && p.lng <= 180
}

/**
 * One press against the job's point. The press's own missing place is said before the job's missing point,
 * since a row with no place has nothing to measure wherever the job is.
 */
export function pressAgainstJob(press: PressPoint | null | undefined, job: LatLng | null | undefined, offLotMiles: number = OFF_LOT_MILES_DEFAULT): PressPlace {
  if (!isPoint(press)) return { kind: 'no_place' }
  if (!isPoint(job)) return { kind: 'no_job_point' }
  if (press.source !== 'gps') return { kind: 'unsure' }
  const reach = offLotMilesOf(offLotMiles) * METERS_PER_MILE
  const error = press.accuracyMeters
  if (error != null && (!Number.isFinite(error) || error < 0 || error > reach)) return { kind: 'unsure' }
  const meters = haversineMeters(press, job)
  return meters <= reach ? { kind: 'on_lot' } : { kind: 'away', miles: meters / METERS_PER_MILE }
}

/** Whether a press is one the person is asked about, and Hours draws in amber. */
export function pressIsAway(place: PressPlace): place is { kind: 'away'; miles: number } {
  return place.kind === 'away'
}

// ---------- The words ----------

/** `0.4 mi` under a mile, `4 mi` from there: the short distance a row carries. */
export function pressMilesShort(miles: number): string {
  if (!Number.isFinite(miles) || miles < 0) return ''
  const tenths = Math.round(miles * 10) / 10
  if (tenths < 1) return `${Math.max(tenths, 0.1).toFixed(1)} mi`
  return `${Math.round(miles).toLocaleString('en-US')} mi`
}

/** `0.4 miles`, `1 mile`, `4 miles`: the distance inside a sentence a person reads. */
export function pressMilesLong(miles: number): string {
  if (!Number.isFinite(miles) || miles < 0) return ''
  const tenths = Math.round(miles * 10) / 10
  if (tenths < 1) return `${Math.max(tenths, 0.1).toFixed(1)} miles`
  const whole = Math.round(miles)
  return whole === 1 ? '1 mile' : `${whole.toLocaleString('en-US')} miles`
}

export const PRESS_ON_LOT_WORDS = 'on the lot'
export const PRESS_UNSURE_WORDS = 'place not sure'

/** How a row draws its press: a green word, an amber line, or small grey words. */
export type PressPlaceTone = 'on_lot' | 'away' | 'quiet'

/**
 * What a row says of its press. The distance is marked as a value (`miles`), so a screen draws it apart from
 * the words. A press with no place, or a job with no point, says nothing: null.
 */
export function pressPlaceWords(place: PressPlace): { tone: PressPlaceTone; words: string } | null {
  switch (place.kind) {
    case 'on_lot':
      return { tone: 'on_lot', words: PRESS_ON_LOT_WORDS }
    case 'away':
      return { tone: 'away', words: `clocked in ${val('miles', pressMilesShort(place.miles))} from the job` }
    case 'unsure':
      return { tone: 'quiet', words: PRESS_UNSURE_WORDS }
    default:
      return null
  }
}

/** What the clock-in sheet asks a person whose press was away from the job. */
export function pressAwayQuestion(miles: number): string {
  return `You are ${val('miles', pressMilesLong(miles))} from the job. Where are you?`
}
