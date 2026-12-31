/**
 * Deliveries by day (punch list #502, PR 1): every job's loads sorted by the day each is due, the late one first.
 *
 * A delivery was a line on one job's Schedule window. Nobody saw every load of the week, and a late load looked the
 * same as one on its way. This kernel turns the loads the app already keeps into the list Materials → Deliveries
 * draws in PR 2 (the owner's picks of 2026-12-08):
 *
 *   * **Needs a call is first.** A load is late when its day has passed and it is not in, or when it is due today,
 *     not in, and work it holds starts by the next working day (the card's call 4). Every late load is under Needs a
 *     call, the ones that hold work first.
 *   * **Tomorrow is the next working day** (`WORKING_WEEKDAYS`). A load due on a Friday that holds Monday's work
 *     needs its call on the Friday.
 *   * **Then today, then each day ahead, then No day yet.** A day with no load has no heading.
 *   * **A load that came stays for the day it came**, under Today with its hour. After that the site's ledger has it.
 *   * **A load expected after its work starts, and not yet due, stays on its day.** Its words say how many days
 *     behind it comes. The Schedule window already draws that slip, and nobody can call a truck in before its day.
 *
 * Pure: the loads and today are handed in, and nothing here reads or writes. Materials → Deliveries draws it since
 * PR 2 (`MaterialsDeliveriesTab.tsx`). A load is source-blind: `loadFromWaitRow` makes one from a delivery wait on a
 * GC project's schedule, and `deliveryLoads.ts` makes the rest from the rows the app keeps, the ordered lines of a
 * job's procurement log among them.
 */
import { calendarYmdInAppTzFromIso, formatDenverTimeOnly, ymdAddDays, ymdDaysBetween } from '../../utils/dateUtils'
import type { WaitRow } from '../gc/schedule/waits'
import type { ScheduleWait } from '../gc/schedule/types'
import { shortDate, weekdayDate } from '../gc/words'
import { telHrefFor } from '../phoneContact'
import { val } from '../valuesInPlace'

/** The days work starts on, Sunday 0 to Saturday 6. Tomorrow, in the late rule, is the next of these. */
export const WORKING_WEEKDAYS: readonly number[] = [1, 2, 3, 4, 5]

/** The headings and the presses, as the mock-up words them. */
export const NEEDS_A_CALL = 'Needs a call'
export const NO_DAY_YET = 'No day yet'
export const CALL_THE_REP = 'Call the rep'
export const SET_THE_DAY = 'Set the day'

/** Where a load is read from: a delivery wait on a GC project's schedule, or an ordered line of a job's procurement log. */
export type LoadSource = 'wait' | 'order'

/** A supply house's rep, as the house's contacts keep them. */
export interface LoadRep {
  name: string
  phone: string
}

/**
 * What a person said when the truck came. A wait the office marks on site in the Schedule window, or a line it marks
 * delivered in Procure, keeps the day alone. The phone's press (PR 3b) keeps the instant, the answer and who pressed.
 */
export interface LoadArrival {
  /** The day it came, in the company's calendar. */
  on: string
  /** The instant of the press. Null: only the day was kept. */
  at: string | null
  /** All of it is here, or Some is missing. Null: nobody said. */
  answer: 'all' | 'short' | null
  /** What is missing, in the person's words: "2 boxes". */
  missing: string | null
  /** Who pressed, by the name they had then. Left out or null: nobody is named. */
  by?: string | null
}

/** One load on its way to a job. */
export interface DeliveryLoad {
  /** One of a kind across sources: `wait:<id>`, `order:<id>`. */
  id: string
  source: LoadSource
  /** What is coming: "Cast iron, level 2". */
  title: string
  /** The job it is for, as the list names it. Empty: no job is known. */
  job: string
  /**
   * The job on the ledger (`jobs_ledger`), for both sources since PR 2: an order's job is the one made from its bid,
   * and a wait's is its GC project's billing job. Null: none is known. The Job Mode card (PR 3) asks by this id.
   */
  jobId: string | null
  /** The GC project a wait is on. Null for an order. */
  projectId: string | null
  /** An order's lines on the procurement log, every one, for the write. Empty for a wait. */
  lineIds: string[]
  /** Current Procure link. The supplier reference is separate, even when both have the same spelling. */
  orderInfo?: { label: string; conflict: boolean; visibleId?: string }
  /** Only an exact whole-load receipt can establish what happened to inventory. */
  inventoryNote?: string
  /** Who brings it: the supply house, or the name the wait was given. */
  from: string
  /** The day it was ordered, or its purchase order was sent. Null: not yet. */
  orderedOn: string | null
  /** The day it is due. Null: no day yet. */
  expectedOn: string | null
  /** The day it shipped. Null: not yet, or nobody said. */
  shippedOn: string | null
  /** Null: not in. */
  arrival: LoadArrival | null
  /**
   * The newest press on a load that is not in, when it said some is missing (PR 3b). The load stays on the list and
   * the work stays held, and its row says who said so and what. Left out or null: nobody said.
   */
  short?: LoadArrival | null
  /** The work that cannot start without it, each with the day it starts. */
  holds: { name: string; start: string }[]
  /** The supply house's rep, where one is on file. */
  rep: LoadRep | null
}

/**
 * Where a load stands today: late and owed a call, due today, coming on a later day, in, or with no day.
 * Null: it came on an earlier day, and the list no longer draws it.
 */
export type LoadStanding = 'call' | 'due' | 'coming' | 'in' | 'noDay'

export type DeliveryRowPress = 'callRep' | 'setDay'

export interface DeliveryRow {
  load: DeliveryLoad
  standing: LoadStanding
  /** The first day work it holds starts. Null: it holds nothing. */
  neededBy: string | null
  /** A late load whose work starts by the next working day. These lead Needs a call. */
  holdsNextWork: boolean
  /** Days from the day the work starts to the day the load is due. Above zero: it comes after the work was to start. */
  daysBehind: number
  /** Beside the load's name: "due today, not in", "Shipped", "In 9:15 am · all of it". Values are marked. */
  status: string
  /** Under the load's name: the job, and what waits on it. Values are marked. */
  detail: string
  /** The press on the row. Null: none. */
  press: DeliveryRowPress | null
}

export type DeliverySectionKind = 'call' | 'today' | 'day' | 'noDay'

export interface DeliverySection {
  /** `call`, `today`, `day:2026-12-10`, `noDay`. */
  key: string
  kind: DeliverySectionKind
  /** The section's day. Null for Needs a call and No day yet. */
  day: string | null
  /** "Needs a call", "Today, Tue Dec 8", "Thu Dec 10", "No day yet". */
  heading: string
  rows: DeliveryRow[]
}

function weekdayOf(ymd: string): number {
  const [y, m, d] = ymd.split('-').map(Number)
  return new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1)).getUTCDay()
}

/** The next day work starts on, after this one. */
export function nextWorkingDay(ymd: string): string {
  let day = ymdAddDays(ymd, 1)
  for (let i = 0; i < 7 && !WORKING_WEEKDAYS.includes(weekdayOf(day)); i++) day = ymdAddDays(day, 1)
  return day
}

/** The first day work the load holds starts. Null: it holds nothing. */
export function loadNeededBy(load: DeliveryLoad): string | null {
  return load.holds.reduce<string | null>((m, h) => (m === null || h.start < m ? h.start : m), null)
}

/** Where a load stands today. Null: it came on an earlier day. */
export function loadStanding(load: DeliveryLoad, today: string): LoadStanding | null {
  if (load.arrival) return load.arrival.on === today ? 'in' : null
  if (!load.expectedOn) return 'noDay'
  if (load.expectedOn < today) return 'call'
  if (load.expectedOn > today) return 'coming'
  const neededBy = loadNeededBy(load)
  return neededBy !== null && neededBy <= nextWorkingDay(today) ? 'call' : 'due'
}

/** "9:15 am", in the company's time zone. Empty when the press kept no instant. */
export function arrivalHour(arrival: LoadArrival): string {
  if (!arrival.at) return ''
  const ms = Date.parse(arrival.at)
  return Number.isFinite(ms) ? formatDenverTimeOnly(ms).replace(/\s?(AM|PM)$/, (_, half: string) => ` ${half.toLowerCase()}`) : ''
}

/** "In 9:15 am · all of it", "In 11:40 am · short 2 boxes", "In" when only the day was kept. */
export function arrivalWords(arrival: LoadArrival): string {
  const hour = arrivalHour(arrival)
  const head = hour ? `In ${val('time', hour)}` : 'In'
  if (arrival.answer === 'all') return `${head} · all of it`
  if (arrival.answer === 'short') return `${head} · ${arrival.missing?.trim() ? `short ${val('missing', arrival.missing.trim())}` : 'some is missing'}`
  return head
}

/** "came short 11:40 am" on the day of the press, "came short Dec 9" after it. Values are marked. */
export function cameShortWords(short: Pick<LoadArrival, 'on' | 'at'>, today: string): string {
  const hour = arrivalHour({ on: short.on, at: short.at, answer: 'short', missing: null })
  if (short.on === today) return hour ? `came short ${val('time', hour)}` : 'came short today'
  return `came short ${val('day', shortDate(short.on))}`
}

/** "Ana said what is missing: 2 boxes", or that some is missing when nobody said what. Values are marked. */
export function missingSaidWords(short: { missing: string | null; by?: string | null }): string {
  const who = short.by?.trim() ? val('who', short.by.trim()) : 'Someone on site'
  const missing = short.missing?.trim()
  return missing ? `${who} said what is missing: ${val('missing', missing)}` : `${who} said some is missing`
}

/** The arrival a wait's own On site step keeps today: the day alone. */
export function arrivalOnDay(on: string): LoadArrival {
  return { on, at: null, answer: null, missing: null }
}

/** The arrival the phone's press keeps (PR 3): the instant, and the day it falls on in the company's calendar. */
export function arrivalAt(at: string, answer: 'all' | 'short', missing: string | null = null): LoadArrival {
  return { on: calendarYmdInAppTzFromIso(at), at, answer, missing: answer === 'short' ? missing : null }
}

function startWords(start: string, today: string): string {
  if (start === today) return 'starts today'
  if (start === ymdAddDays(today, 1)) return 'starts tomorrow'
  if (start < today) return `was to start ${val('day', shortDate(start))}`
  return `starts ${val('day', weekdayDate(start))}`
}

function days(n: number): string {
  return `${val('count', String(n))} ${n === 1 ? 'day' : 'days'}`
}

/** "Ordered Dec 3", "Purchase order sent Dec 3", "Not ordered yet". */
function orderedWords(load: DeliveryLoad): string {
  if (!load.orderedOn) return 'Not ordered yet'
  return `${load.source === 'order' ? 'Purchase order sent' : 'Ordered'} ${val('day', shortDate(load.orderedOn))}`
}

function joined(...parts: string[]): string {
  return parts.filter(Boolean).join(' · ')
}

/** One load as the list draws it. Null: it came on an earlier day. */
export function deliveryRow(load: DeliveryLoad, today: string): DeliveryRow | null {
  const standing = loadStanding(load, today)
  if (standing === null) return null
  const neededBy = loadNeededBy(load)
  const daysBehind = neededBy && load.expectedOn ? (ymdDaysBetween(neededBy, load.expectedOn) ?? 0) : 0
  const job = load.job.trim() ? val('job', load.job.trim()) : ''
  const first = [...load.holds].sort((a, b) => a.start.localeCompare(b.start) || a.name.localeCompare(b.name))[0]
  const more = load.holds.length - 1
  const held = first ? `${val('work', first.name)} ${startWords(first.start, today)} and cannot without it${more > 0 ? `, and ${val('count', String(more))} more ${more === 1 ? 'waits' : 'wait'}` : ''}` : ''
  const needed = neededBy ? `needed ${val('day', shortDate(neededBy))}${daysBehind > 0 ? `, ${days(daysBehind)} before it comes` : ''}` : ''
  const base = { load, standing, neededBy, daysBehind }
  if (standing === 'in') {
    const by = load.arrival?.by?.trim()
    return { ...base, holdsNextWork: false, status: arrivalWords(load.arrival as LoadArrival), detail: joined(job, by ? `taken in by ${val('who', by)}` : ''), press: null }
  }
  // A load a person called short is not in: it keeps its place on the list, and says when it came short and who said what.
  const short = load.short ?? null
  const cameShort = short ? cameShortWords(short, today) : ''
  const said = short ? missingSaidWords(short) : ''
  if (standing === 'noDay') return { ...base, holdsNextWork: false, status: cameShort, detail: joined(job, orderedWords(load), said), press: 'setDay' }
  if (standing === 'call') {
    const dueToday = load.expectedOn === today
    return {
      ...base,
      holdsNextWork: neededBy !== null && neededBy <= nextWorkingDay(today),
      status: short ? joined(dueToday ? 'due today' : `due ${val('day', shortDate(load.expectedOn))}`, cameShort) : dueToday ? 'due today, not in' : `due ${val('day', shortDate(load.expectedOn))}, not in`,
      detail: joined(job, held, said),
      press: 'callRep',
    }
  }
  const way = load.shippedOn ? 'Shipped' : load.orderedOn ? '' : 'Not ordered yet'
  return { ...base, holdsNextWork: false, status: joined(standing === 'due' ? 'due today' : '', way, cameShort), detail: joined(job, needed, said), press: null }
}

const byName = (a: DeliveryRow, b: DeliveryRow) => a.load.job.localeCompare(b.load.job) || a.load.title.localeCompare(b.load.title) || a.load.id.localeCompare(b.load.id)

/** Needs a call: the loads that hold work starting by the next working day, by that day. Then the rest, longest overdue first. */
function byCall(a: DeliveryRow, b: DeliveryRow): number {
  if (a.holdsNextWork !== b.holdsNextWork) return a.holdsNextWork ? -1 : 1
  if (a.holdsNextWork) return (a.neededBy ?? '').localeCompare(b.neededBy ?? '') || byName(a, b)
  return (a.load.expectedOn ?? '').localeCompare(b.load.expectedOn ?? '') || byName(a, b)
}

/** Today: what is still due first, then what came, in the order it came. */
function byToday(a: DeliveryRow, b: DeliveryRow): number {
  if ((a.standing === 'in') !== (b.standing === 'in')) return a.standing === 'in' ? 1 : -1
  if (a.standing === 'in') return (a.load.arrival?.at ?? '').localeCompare(b.load.arrival?.at ?? '') || byName(a, b)
  return byName(a, b)
}

/** No day yet: the oldest order first, and what was never ordered last. */
function byOrdered(a: DeliveryRow, b: DeliveryRow): number {
  return (a.load.orderedOn ?? '9999').localeCompare(b.load.orderedOn ?? '9999') || byName(a, b)
}

/**
 * Every load by day: Needs a call, then today, then each day ahead, then No day yet. A section with no load is left
 * out, so an empty list is no sections at all.
 */
export function deliveriesByDay(loads: ReadonlyArray<DeliveryLoad>, today: string): DeliverySection[] {
  const rows = loads.flatMap((load) => deliveryRow(load, today) ?? [])
  const call = rows.filter((r) => r.standing === 'call').sort(byCall)
  const now = rows.filter((r) => r.standing === 'due' || r.standing === 'in').sort(byToday)
  const noDay = rows.filter((r) => r.standing === 'noDay').sort(byOrdered)
  const ahead = new Map<string, DeliveryRow[]>()
  for (const r of rows) {
    if (r.standing !== 'coming' || !r.load.expectedOn) continue
    ahead.set(r.load.expectedOn, [...(ahead.get(r.load.expectedOn) ?? []), r])
  }
  const sections: DeliverySection[] = []
  if (call.length > 0) sections.push({ key: 'call', kind: 'call', day: null, heading: NEEDS_A_CALL, rows: call })
  if (now.length > 0) sections.push({ key: 'today', kind: 'today', day: today, heading: `Today, ${weekdayDate(today)}`, rows: now })
  for (const day of [...ahead.keys()].sort()) sections.push({ key: `day:${day}`, kind: 'day', day, heading: weekdayDate(day), rows: (ahead.get(day) ?? []).sort(byName) })
  if (noDay.length > 0) sections.push({ key: 'noDay', kind: 'noDay', day: null, heading: NO_DAY_YET, rows: noDay })
  return sections
}

/** The loads owed a call, in the list's order: what the office's Needs you card counts. */
export function loadsNeedingACall(loads: ReadonlyArray<DeliveryLoad>, today: string): DeliveryRow[] {
  return deliveriesByDay(loads, today).find((s) => s.kind === 'call')?.rows ?? []
}

/**
 * One job's loads due today and not in: what the Job Mode card's line counts, and what It's here is pressed on. A
 * load whose day passed counts too, since its truck may come today and the person on site must be able to say so.
 */
export function arrivingToday(loads: ReadonlyArray<DeliveryLoad>, jobId: string, today: string): DeliveryLoad[] {
  return loads
    .filter((l) => l.jobId === jobId && !l.arrival && l.expectedOn !== null && l.expectedOn <= today)
    .sort((a, b) => (a.expectedOn ?? '').localeCompare(b.expectedOn ?? '') || a.title.localeCompare(b.title) || a.id.localeCompare(b.id))
}

/** The Job Mode card's part of its one line: "1 load arrives today". Null when none does. */
export function arrivesTodayPart(count: number): string | null {
  const n = Math.floor(count)
  if (!Number.isFinite(n) || n <= 0) return null
  return `${n} ${n === 1 ? 'load arrives' : 'loads arrive'} today`
}

/** What a delivery wait says when nobody was named to bring it (finding 1086). */
export const NO_SUPPLIER_NAMED = 'This delivery names no supplier.'

/**
 * A wait's From left blank is kept as the form's own stand-in, *The supplier*. That is nobody's name, so the load
 * carries no `from` and its row never says a house of that name has no rep.
 */
export function namesNoSupplier(who: string | null | undefined): boolean {
  const w = (who ?? '').trim().toLowerCase()
  return w === '' || w === 'the supplier'
}

/**
 * What Call the rep does on a late load's row, or the words that say no rep is on file. `door` is where the row
 * sends the person: the supply houses, where a rep is kept, or the schedule, where a wait's supplier is named.
 */
export type RepPress = { kind: 'call'; label: string; href: string; who: string } | { kind: 'none'; words: string; door: 'supplyHouses' | 'schedule' }

export function repPress(load: DeliveryLoad): RepPress {
  const from = load.from.trim()
  const name = load.rep?.name.trim() ?? ''
  const phone = load.rep?.phone.trim() ?? ''
  if (!from && load.source === 'wait') return { kind: 'none', words: NO_SUPPLIER_NAMED, door: 'schedule' }
  if (!phone) return { kind: 'none', words: from ? `No rep is on file for ${from}.` : 'No rep is on file.', door: 'supplyHouses' }
  return { kind: 'call', label: CALL_THE_REP, href: telHrefFor(phone), who: joinedWho(name, from) }
}

function joinedWho(name: string, from: string): string {
  if (name && from) return `${name} at ${from}`
  return name || from
}

/**
 * A delivery wait on a GC project's schedule as a load. The wait's On site step keeps a day and nothing more, so the
 * arrival has no hour here: `withArrivals` in `deliveryArrival.ts` lays the phone's press onto it. A wait names who brings it in typed words, so it carries no rep here:
 * `withReps` in `deliveryLoads.ts` looks the name up among the supply houses. Null for a wait that is not a delivery.
 * It reads the wait and what it holds and nothing else of a `WaitRow`, so the tab's light read can hand it both.
 */
export function loadFromWaitRow(row: { wait: ScheduleWait; holds: ReadonlyArray<Pick<WaitRow['holds'][number], 'name' | 'start'>> }, project: { id: string; name: string; billingJobId?: string | null }): DeliveryLoad | null {
  const w = row.wait
  if (w.kind !== 'delivery') return null
  return {
    id: `wait:${w.id}`,
    source: 'wait',
    title: w.title,
    job: project.name,
    jobId: project.billingJobId ?? null,
    projectId: project.id,
    lineIds: [],
    from: namesNoSupplier(w.who) ? '' : w.who,
    orderedOn: w.askedOn,
    expectedOn: w.expectedOn,
    shippedOn: w.shippedOn ?? null,
    arrival: w.doneOn ? arrivalOnDay(w.doneOn) : null,
    holds: row.holds.map((h) => ({ name: h.name, start: h.start })),
    rep: null,
  }
}

/** What Set the day changes: a wait's expected day on its project's schedule, or the expected day of an order's lines. */
export type LoadDayWrite = { kind: 'wait'; projectId: string; waitId: string; on: string } | { kind: 'order'; lineIds: string[]; on: string }

/** The write behind Set the day for a load. Null: the load names nothing to write to. */
export function loadDayWrite(load: Pick<DeliveryLoad, 'id' | 'source' | 'projectId' | 'lineIds'>, on: string): LoadDayWrite | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(on)) return null
  if (load.source === 'wait') {
    const waitId = load.id.startsWith('wait:') ? load.id.slice('wait:'.length) : ''
    return waitId && load.projectId ? { kind: 'wait', projectId: load.projectId, waitId, on } : null
  }
  return load.lineIds.length > 0 ? { kind: 'order', lineIds: [...load.lineIds], on } : null
}
