/**
 * A delivery's arrival (punch list #502, PR 3b): what the person on the job presses when the truck comes.
 *
 * The Job Mode card's one line says *1 load arrives today*, with **It's here** on it. The press opens the arrival
 * sheet, which names each load due today or overdue and asks two things: **All of it is here**, or **Some is
 * missing**. The press keeps the time and where the person stands, and the ticket's photo follows with the camera of
 * the card's own Ticket line (the owner's picks of 2026-12-08, the card's decisions 4, 5 and 9).
 *
 * The database decides (`delivery_loads_for_job`, `delivery_arrive`, `delivery_arrival_set_ticket`, migration
 * `20261210031118`). Pure here: the function's rows as loads, the words on the sheet, the press's arguments, and the
 * arrivals the Deliveries tab reads laid onto its loads, so a load that came says its hour and a short one says who
 * said so. The reads and the press are `deliveryArrivalIo.ts`.
 */
import type { Tables } from '../../types/database'
import { calendarYmdInAppTzFromIso } from '../../utils/dateUtils'
import { shortDate } from '../gc/words'
import { val } from '../valuesInPlace'
import { cameShortWords, missingSaidWords, type DeliveryLoad, type LoadArrival } from './deliveriesByDay'

/** The presses and the sheet's own words, as the card's mock-up says them. */
export const ITS_HERE = 'It’s here'
export const ARRIVING_TODAY = 'Arriving today'
export const ALL_OF_IT_IS_HERE = 'All of it is here'
export const SOME_IS_MISSING = 'Some is missing'
export const WHAT_IS_MISSING = 'What is missing'
export const WHAT_IS_MISSING_HINT = 'Say what did not come, as 2 boxes of elbows. You may leave it blank.'
export const ARRIVAL_KEEPS = 'The press keeps the time and where you stand.'
export const ARRIVAL_TICKET_ASK = 'Take a photo of the ticket. It is the paper the office needs for the bill.'
export const ARRIVAL_TICKET_TIED = 'The ticket’s photo is with this delivery.'
export const ARRIVAL_TICKET_KEPT = 'The ticket’s photo is kept on the phone. It goes to the job when the signal is back.'
export const ARRIVAL_PRESS_FAILED = 'Could not keep the arrival.'
export const ARRIVAL_TICKET_FAILED = 'The ticket is on the job, and could not be put with this delivery.'
/** The words for what is missing are kept to this many characters, as the database keeps them. */
export const MISSING_MAX = 300

export type ArrivalAnswer = 'all' | 'short'

/** The last press on a load, when it said some is missing. */
export interface JobLoadShort {
  missing: string | null
  /** The instant of that press. */
  at: string | null
  by: string | null
}

/** One load due today or overdue and not in, on one job: what **It's here** is pressed on. */
export interface JobLoad {
  /** One of a kind on the sheet: `wait:<id>`, or `order:<its lines>`. */
  key: string
  source: 'wait' | 'order'
  waitId: string | null
  lineIds: string[]
  title: string
  /** Who brings it. Empty: nobody is named. */
  from: string
  expectedOn: string | null
  short: JobLoadShort | null
  /**
   * Whether work waits on it (finding 1096). The Deliveries tab knows; the job's own read does not say, and leaves
   * this out. The kept note names freed work only where the load held some.
   */
  holdsWork?: boolean
}

const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')
const isDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)

function shortOf(v: unknown): JobLoadShort | null {
  if (!v || typeof v !== 'object') return null
  const o = v as Record<string, unknown>
  return { missing: text(o.missing) || null, at: text(o.at) || null, by: text(o.by) || null }
}

/** `delivery_loads_for_job`'s answer as loads, in the function's own order. Anything that is not a whole load is left out. */
export function jobLoadsFromRows(rows: unknown): JobLoad[] {
  if (!Array.isArray(rows)) return []
  return rows.flatMap((r): JobLoad[] => {
    if (!r || typeof r !== 'object') return []
    const o = r as Record<string, unknown>
    const lineIds = Array.isArray(o.line_ids) ? o.line_ids.filter((id): id is string => typeof id === 'string' && id !== '') : []
    const waitId = text(o.wait_id) || null
    const base = { title: text(o.title) || 'A delivery', from: text(o.from), expectedOn: isDay(o.expected_on) ? o.expected_on : null, short: shortOf(o.short) }
    if (o.source === 'wait') return waitId ? [{ ...base, key: `wait:${waitId}`, source: 'wait', waitId, lineIds: [] }] : []
    if (o.source === 'order') return lineIds.length > 0 ? [{ ...base, key: `order:${lineIds.join(',')}`, source: 'order', waitId: null, lineIds }] : []
    return []
  })
}

/**
 * A load of the Deliveries tab as the sheet's load, for the office's press on its row. Null: the load is in, has no
 * job on the ledger, or names nothing to press on.
 */
export function jobLoadOfDelivery(load: DeliveryLoad): JobLoad | null {
  if (load.arrival || !load.jobId) return null
  const short = load.short ? { missing: load.short.missing, at: load.short.at, by: load.short.by ?? null } : null
  const base = { title: load.title, from: load.from, expectedOn: load.expectedOn, short, holdsWork: load.holds.length > 0 }
  if (load.source === 'wait') {
    const waitId = load.id.startsWith('wait:') ? load.id.slice('wait:'.length) : ''
    return waitId ? { ...base, key: load.id, source: 'wait', waitId, lineIds: [] } : null
  }
  return load.lineIds.length > 0 ? { ...base, key: load.id, source: 'order', waitId: null, lineIds: [...load.lineIds] } : null
}

/** Under a load's name on the sheet: who brings it and when it was due. Values are marked. */
export function jobLoadWords(load: Pick<JobLoad, 'from' | 'expectedOn'>, today: string): string {
  const from = load.from.trim() ? `from ${val('from', load.from.trim())}` : ''
  const due = !load.expectedOn ? '' : load.expectedOn === today ? 'due today' : load.expectedOn < today ? `was due ${val('day', shortDate(load.expectedOn))}` : `due ${val('day', shortDate(load.expectedOn))}`
  return [from, due].filter(Boolean).join(' · ')
}

/** The sheet's note on a load a person already called short: when, who and what. Values are marked. */
export function jobLoadShortWords(short: JobLoadShort, today: string): string {
  const on = short.at && Number.isFinite(Date.parse(short.at)) ? calendarYmdInAppTzFromIso(short.at) : ''
  const when = on ? cameShortWords({ on, at: short.at }, today) : 'came short'
  return `It ${when}. ${missingSaidWords(short)}.`
}

/** What is missing as the press sends it: trimmed, kept to the database's length, and nothing when blank. */
export function missingClean(words: string | null | undefined): string | null {
  const w = (words ?? '').trim().slice(0, MISSING_MAX).trim()
  return w || null
}

/** Where the person stands, as the phone gave it. */
export interface ArrivalFix {
  lat: number
  lng: number
  accuracyM: number | null
}

/** The arguments of `delivery_arrive`. A wait names its row and an order its lines. A place is whole or left out. */
export interface ArriveArgs {
  p_job_id: string
  p_source: 'wait' | 'order'
  p_wait_id: string | null
  p_line_ids: string[]
  p_answer: ArrivalAnswer
  p_missing: string | null
  p_lat: number | null
  p_lng: number | null
  p_accuracy_m: number | null
}

export function arriveArgs(input: { jobId: string; load: Pick<JobLoad, 'source' | 'waitId' | 'lineIds'>; answer: ArrivalAnswer; missing?: string | null; fix?: ArrivalFix | null }): ArriveArgs {
  const fix = input.fix && Number.isFinite(input.fix.lat) && Number.isFinite(input.fix.lng) ? input.fix : null
  const accuracy = fix && typeof fix.accuracyM === 'number' && Number.isFinite(fix.accuracyM) && fix.accuracyM >= 0 ? fix.accuracyM : null
  return {
    p_job_id: input.jobId,
    p_source: input.load.source,
    p_wait_id: input.load.source === 'wait' ? input.load.waitId : null,
    p_line_ids: input.load.source === 'order' ? [...input.load.lineIds] : [],
    p_answer: input.answer,
    p_missing: input.answer === 'short' ? missingClean(input.missing) : null,
    p_lat: fix ? fix.lat : null,
    p_lng: fix ? fix.lng : null,
    p_accuracy_m: accuracy,
  }
}

/** What the sheet says on a load once its press is kept. Values are marked. */
export function arrivalKeptWords(answer: ArrivalAnswer, hour: string, missing: string | null): string {
  const at = hour ? ` ${val('time', hour)}` : ''
  if (answer === 'all') return `In${at} · all of it`
  return missing ? `Kept${at} · short ${val('missing', missing)}` : `Kept${at} · some is missing`
}

/**
 * Under a kept press: what it did. A short load stays on the list and its work stays held. A load that is all here
 * frees the work it held, and the note says so only where it held some (finding 1096: an ordered line on no
 * schedule read *The work it held is free to start.*). Where the read does not say, the note does not claim it.
 */
export function arrivalKeptNote(answer: ArrivalAnswer, holdsWork?: boolean): string {
  if (answer === 'short') return 'The load stays on the list until all of it is here. The office reads what is missing on Deliveries.'
  if (holdsWork === true) return 'The work it held is free to start.'
  if (holdsWork === false) return 'It is marked in. No work was waiting on it.'
  return 'It is marked in. Any work it held is free to start.'
}

/** The card's line is read again when the page comes back to the front with a read this old. */
export const JOB_LOADS_STALE_MS = 5 * 60_000

export function jobLoadsAreStale(at: number | null | undefined, now: number): boolean {
  return at == null || now - at >= JOB_LOADS_STALE_MS
}

// ---------- The Deliveries tab: the hour, and who said short ----------

/** An arrival's row, as the tab reads it. */
export type ArrivalRowLite = Pick<Tables<'delivery_arrivals'>, 'id' | 'source' | 'wait_id' | 'line_ids' | 'arrived_at' | 'arrived_on' | 'answer' | 'missing' | 'by_name'>

const newestFirst = (a: ArrivalRowLite, b: ArrivalRowLite) => b.arrived_at.localeCompare(a.arrived_at) || b.id.localeCompare(a.id)

function arrivalsOf(load: DeliveryLoad, arrivals: ReadonlyArray<ArrivalRowLite>): ArrivalRowLite[] {
  if (load.source === 'wait') {
    const waitId = load.id.startsWith('wait:') ? load.id.slice('wait:'.length) : ''
    return waitId ? arrivals.filter((a) => a.source === 'wait' && a.wait_id === waitId).sort(newestFirst) : []
  }
  const lines = new Set(load.lineIds)
  return arrivals.filter((a) => a.source === 'order' && (a.line_ids ?? []).some((id) => lines.has(id))).sort(newestFirst)
}

function saidOf(a: ArrivalRowLite): LoadArrival {
  const answer: ArrivalAnswer = a.answer === 'short' ? 'short' : 'all'
  return { on: a.arrived_on, at: a.arrived_at, answer, missing: answer === 'short' ? a.missing?.trim() || null : null, by: a.by_name.trim() || null }
}

/**
 * The tab's loads with what the presses kept. A load that is in takes the hour and the name of the press that said
 * all of it is here on the day it came. A load not in whose newest press said some is missing carries that press as
 * `short`, as the Job Mode card's list does. A load nobody pressed on is handed back as it was, so a wait the office
 * marked on site in the Schedule window still reads *In* with no hour.
 */
export function withArrivals(loads: ReadonlyArray<DeliveryLoad>, arrivals: ReadonlyArray<ArrivalRowLite>): DeliveryLoad[] {
  if (arrivals.length === 0) return [...loads]
  return loads.map((load) => {
    const mine = arrivalsOf(load, arrivals)
    if (mine.length === 0) return load
    if (load.arrival) {
      const on = load.arrival.on
      const all = mine.find((a) => a.answer === 'all' && a.arrived_on === on)
      return all ? { ...load, arrival: saidOf(all) } : load
    }
    const newest = mine[0] as ArrivalRowLite
    return newest.answer === 'short' ? { ...load, short: saidOf(newest) } : load
  })
}
