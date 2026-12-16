/**
 * The photo's facts (punch list #496, PR 1): one sentence a customer can read of when and where a photo was
 * taken, the small line under it that says where those facts came from, and whether the proof is strong.
 *
 *   Taken Tue Dec 8 at 2:41 pm, on the job's lot.
 *   The camera's own time and place · by Marco Ellison
 *
 * A picture with no time of its own says so, since the word on the company's site is verification:
 *
 *   Received Wed Dec 9 at 8:02 am.
 *   The photo carried no time and no place. This is when it reached us. · sent by Marco Ellison
 *
 * What comes in: the photo's time (`taken_at`), where that time came from (`photoTakenAt.ts` reads the file
 * and knows; the row keeps it as `taken_at_from` once that column is there), the point the phone gave at the
 * shot (`paintedSpot.ts`, punch list #413), the job's own point and the Settings number that says how far the
 * lot reaches (`clock/pressPlace.ts`, punch list #504, so the lot means one thing in the app).
 *
 * The rules, each one a pick taken on the owner's behalf on 2026-12-11 and listed on the card:
 * - A photo kept before the app wrote down where its time came from reads *Taken*, with its place, and its
 *   small line claims nothing of the time. It is never *Received* and never *The camera's own time*.
 * - The place is in the sentence only when it was measured: the phone gave a point sure enough to hold
 *   against the lot's reach, and the job has a point. Anything else leaves the place out.
 * - A picture with no time of its own never carries a place in its sentence. The phone's place at the moment
 *   it was added is said in the small line, as the phone's.
 *
 * Shared: card #497 keeps these facts on a marked copy, and card #502 reads them for a delivery ticket's
 * photo. Pure: nothing here reads the database or the clock.
 */
import { OFF_LOT_MILES_DEFAULT, pressAgainstJob, type PressPlace } from '../clock/pressPlace'
import type { LatLng } from '../jobTravelEstimate'
import { takenPointFromRow } from '../paintedMap/paintedSpot'
import { plainSentence, val } from '../valuesInPlace'
import { APP_CALENDAR_TZ } from '../../utils/dateUtils'

// ---------- Where a photo's time came from ----------

/** The picture's own time (its Exif), or the moment it reached the app. */
export type PhotoTimeFrom = 'file' | 'upload'

/** The row's column, once it is there. A row from before it keeps none. */
export const PHOTO_TIME_FROM_COLUMN = 'taken_at_from'

/** What a stored value means: `file`, `upload`, or null for a row that keeps none (or keeps a word nobody wrote). */
export function photoTimeFromOf(value: unknown): PhotoTimeFrom | null {
  return value === 'file' || value === 'upload' ? value : null
}

/** What the send writes, from what `takenAtFromBytes` said of the file. */
export function photoTimeFromOfFile(fromFile: boolean): PhotoTimeFrom {
  return fromFile ? 'file' : 'upload'
}

/**
 * The column on the row the send writes (PR 2), beside `takenPointColumns`. A shot whose send never learned
 * which it was (one an older copy of the app kept on the phone) names no column, so its row keeps none and a
 * resend never wipes a word the first send wrote.
 */
export function photoTimeFromColumns(from: unknown): { taken_at_from?: PhotoTimeFrom } {
  const word = photoTimeFromOf(from)
  return word ? { [PHOTO_TIME_FROM_COLUMN]: word } : {}
}

// ---------- The facts ----------

/** The point a photo keeps (`TakenPoint` fits). */
export type PhotoFactsPoint = { lat: number; lng: number; accuracyM?: number | null }

export type PhotoFactsInput = {
  /** The photo's time, ISO (`taken_at`). */
  takenAt: string | null | undefined
  /** Where that time came from; null or missing for a row that keeps no word of it. */
  timeFrom: PhotoTimeFrom | null | undefined
  /** Where the phone was at the shot, or null when the row keeps no point. */
  point?: PhotoFactsPoint | null
  /** The job's own point, or null when its address has none saved. */
  jobPoint?: LatLng | null
  /** How far the lot reaches, in miles (the Settings number). */
  offLotMiles?: number
  /** Who took it. Left out on paper and in a customer's portal. */
  byName?: string | null
  /** The reader's now. A photo of another year says its year. */
  nowMs?: number
}

/**
 * How much the facts prove of the time.
 * - `strong`: the time is the picture's own.
 * - `weak`: the picture carried none, and the time is when it reached the app.
 * - `unknown`: the row is from before the app kept which.
 */
export type PhotoProof = 'strong' | 'weak' | 'unknown'

/** Where the photo was against the job, when that can be said. */
export type PhotoPlace = { kind: 'on_lot' } | { kind: 'away'; miles: number } | { kind: 'not_measured' } | { kind: 'no_place' }

export type PhotoFacts = {
  proof: PhotoProof
  place: PhotoPlace
  /** *Taken ⟪when|Tue Dec 8 at 2:41 pm⟫, on the job's lot.* Values are marked for `ValueSentence`. */
  sentence: string
  /** The small line: where the facts came from. Plain words, no values. */
  source: string
  /** *by Marco Ellison*, *sent by Marco Ellison*, or '' with no name. A screen inside the company draws it; paper does not. */
  who: string
}

export const PHOTO_FACTS_WORDS = {
  onLot: 'on the job’s lot',
  ownTimeAndPlace: 'The camera’s own time and place',
  ownTimeNoPlace: 'The camera’s own time. No place was kept.',
  noTimeNoPlace: 'The photo carried no time and no place. This is when it reached us.',
  noTime: 'The photo carried no time of its own. This is when it reached us.',
  before: 'This photo is from before the app kept where a time came from.',
  beforeNoPlace: 'This photo is from before the app kept where a time came from. No place was kept.',
  /** Under a new photo's tile, at the shot (PR 2). */
  shotNoTime: 'This picture carried no time of its own. Take it with the camera for a proof.',
  takeAgain: 'Take it again',
  /** The filter on Documents → Photos (PR 2). */
  filterNoTime: 'No time of its own',
} as const

const partsFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: APP_CALENDAR_TZ,
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
})

function partsOf(ms: number): Record<string, string> {
  const out: Record<string, string> = {}
  for (const p of partsFormatter.formatToParts(new Date(ms))) if (p.type !== 'literal') out[p.type] = p.value
  return out
}

/**
 * *Tue Dec 8 at 2:41 pm*, on the company's calendar: the day and the minute, as a person says them. A photo of
 * another year than the reader's now says its year, *Tue Dec 8, 2025 at 2:41 pm*, and so does every photo when
 * `nowMs` is left out, since paper is read in years to come. '' when the time does not parse.
 */
export function photoWhenWords(iso: string | null | undefined, nowMs?: number): string {
  const ms = Date.parse(iso ?? '')
  if (!Number.isFinite(ms)) return ''
  const p = partsOf(ms)
  const sameYear = nowMs != null && Number.isFinite(nowMs) && partsOf(nowMs).year === p.year
  const day = `${p.weekday} ${p.month} ${p.day}${sameYear ? '' : `, ${p.year}`}`
  return `${day} at ${p.hour}:${p.minute} ${(p.dayPeriod ?? '').toLowerCase()}`.trim()
}

/** *0.4 miles*, *1 mile*, *1.2 miles*, *12 miles*: to the tenth under ten miles, whole from there. */
export function photoMilesWords(miles: number): string {
  if (!Number.isFinite(miles) || miles < 0) return ''
  if (miles >= 9.95) return `${Math.round(miles).toLocaleString('en-US')} miles`
  const tenths = Math.max(Math.round(miles * 10) / 10, 0.1)
  return tenths === 1 ? '1 mile' : `${tenths.toFixed(1).replace(/\.0$/, '')} miles`
}

/** The photo's point against the job: on the lot, how far, or that it cannot be said. */
export function photoPlaceOf(point: PhotoFactsPoint | null | undefined, jobPoint: LatLng | null | undefined, offLotMiles: number = OFF_LOT_MILES_DEFAULT): PhotoPlace {
  // A photo keeps a point only from the phone's own reading, never one guessed from the network.
  const press: PressPlace = pressAgainstJob(point ? { lat: point.lat, lng: point.lng, source: 'gps', accuracyMeters: point.accuracyM ?? null } : null, jobPoint, offLotMiles)
  if (press.kind === 'on_lot') return { kind: 'on_lot' }
  if (press.kind === 'away') return { kind: 'away', miles: press.miles }
  return press.kind === 'no_place' ? { kind: 'no_place' } : { kind: 'not_measured' }
}

/** *on the job's lot* or *⟪miles|1.2 miles⟫ from the job*; '' when the place was not measured. */
export function photoPlaceWords(place: PhotoPlace): string {
  if (place.kind === 'on_lot') return PHOTO_FACTS_WORDS.onLot
  if (place.kind === 'away') return `${val('miles', photoMilesWords(place.miles))} from the job`
  return ''
}

/**
 * The facts of one photo, or null when its time does not parse: a photo with no time draws no line at all.
 */
export function photoFacts(input: PhotoFactsInput): PhotoFacts | null {
  const when = photoWhenWords(input.takenAt, input.nowMs)
  if (!when) return null
  const timeFrom = photoTimeFromOf(input.timeFrom)
  const place = photoPlaceOf(input.point, input.jobPoint, input.offLotMiles)
  const placeWords = photoPlaceWords(place)
  const name = (input.byName ?? '').trim()

  if (timeFrom === 'upload') {
    const phoneWas = placeWords ? ` The phone was ${plainSentence(placeWords)} then.` : ''
    return {
      proof: 'weak',
      place,
      sentence: `Received ${val('when', when)}.`,
      source: place.kind === 'no_place' ? PHOTO_FACTS_WORDS.noTimeNoPlace : `${PHOTO_FACTS_WORDS.noTime}${phoneWas}`,
      who: name ? `sent by ${name}` : '',
    }
  }

  const sentence = `Taken ${val('when', when)}${placeWords ? `, ${placeWords}` : ''}.`
  const who = name ? `by ${name}` : ''
  const noPlace = place.kind === 'no_place'
  if (timeFrom === 'file') return { proof: 'strong', place, sentence, source: noPlace ? PHOTO_FACTS_WORDS.ownTimeNoPlace : PHOTO_FACTS_WORDS.ownTimeAndPlace, who }
  return { proof: 'unknown', place, sentence, source: noPlace ? PHOTO_FACTS_WORDS.beforeNoPlace : PHOTO_FACTS_WORDS.before, who }
}

// ---------- The line under an opened photo ----------

/** The photo sources whose rows keep where the time came from, and the point: a job photo and a report photo. */
export const PHOTO_PROOF_SOURCES = ['job', 'report'] as const
export type PhotoProofSource = (typeof PHOTO_PROOF_SOURCES)[number]

export function photoKeepsProof(source: string): source is PhotoProofSource {
  return (PHOTO_PROOF_SOURCES as ReadonlyArray<string>).includes(source)
}

/** What an opened photo's own row says, as the read by id hands it over. */
export type PhotoProofRow = { taken_at_from?: unknown; created_at?: string | null; taken_lat?: number | null; taken_lng?: number | null; taken_accuracy_m?: number | null }

export type PhotoProofInput = {
  /** The list's word for where the photo came from (`uploaded_photos.source`). */
  source: string
  takenAt: string | null | undefined
  byName?: string | null
  /** The photo's own row, or null while it is not read or when the read failed. */
  row: PhotoProofRow | null | undefined
  jobPoint?: LatLng | null
  offLotMiles?: number
  nowMs?: number
}

/**
 * The facts an opened photo draws, or null when it draws no line: a photo of a kind whose row keeps none of
 * this (a box's, a checklist's, a message's), a row that was not read, or a time that does not parse. A row
 * that was not read is never called *from before*: nothing is said of a photo nothing was read of.
 *
 * *Received* reads the moment the row was made (`created_at`), where the read has it, and not `taken_at`.
 */
export function photoProofOfRow(input: PhotoProofInput): PhotoFacts | null {
  if (!photoKeepsProof(input.source) || !input.row) return null
  const timeFrom = photoTimeFromOf(input.row.taken_at_from)
  // *This is when it reached us* has to be that moment: the row's own first one. A picture with no time of its
  // own keeps its file's date as `taken_at` when it was picked at a desk, and that can be days before it was added.
  const reached = timeFrom === 'upload' && Number.isFinite(Date.parse(input.row.created_at ?? '')) ? input.row.created_at : null
  return photoFacts({
    takenAt: reached ?? input.takenAt,
    timeFrom,
    point: takenPointFromRow(input.row),
    jobPoint: input.jobPoint,
    offLotMiles: input.offLotMiles,
    byName: input.byName,
    nowMs: input.nowMs,
  })
}

/**
 * The small lines under the sentence, in order. *The camera's own time and place · by Marco Ellison* is one
 * line. A source that is a sentence of its own ends in a full stop, and who took it sits on the line under it.
 */
export function photoFactsSmallLines(facts: Pick<PhotoFacts, 'source' | 'who'>): string[] {
  if (!facts.who) return [facts.source]
  return facts.source.endsWith('.') ? [facts.source, facts.who] : [`${facts.source} · ${facts.who}`]
}

/** Whether a photo is one the *No time of its own* filter shows: its time is when it reached the app. */
export function photoHasNoTimeOfItsOwn(timeFrom: unknown): boolean {
  return photoTimeFromOf(timeFrom) === 'upload'
}

/**
 * The one line a printed report and a customer's portal carry, without who took it:
 * *Taken Tue Dec 8, 2026 at 2:41 pm, on the job's lot · the camera's own time and place*. Plain words.
 * A weak proof prints in its own words, since leaving it off would read as hiding it.
 */
export function photoFactsStamp(facts: PhotoFacts): string {
  const sentence = plainSentence(facts.sentence).replace(/\.$/, '')
  const source = plainSentence(facts.source).replace(/\.$/, '')
  return `${sentence} · ${source.charAt(0).toLowerCase()}${source.slice(1)}`
}
