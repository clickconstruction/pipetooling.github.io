/**
 * Permits, the research note (punch list #464, step 4): a robot reads the first band before a person
 * does. For a permit in *We want it*, and in *Acceptable* once the first band is done, the note says
 * what the app already holds about the name on it: its permits of the last year, the plumbers on its
 * jobs, our bids with it and why the lost ones were lost, how it pays, who to ask for and the lot. Each fact says
 * where it came from, and the note says what it could not find. The last band is never read.
 *
 * This is the pure half, and it runs twice: on the edge, where `permit-research` writes the note each
 * morning after the pull, and in the browser, which draws what was written. The bands a run reads are
 * the skim's own (`skimDeck`, `permitBand`), so the robot and the screen never disagree on a band.
 * The note itself reads nothing outside the building. The lot is the county's record as it was last
 * kept, by a person's press or by the morning's robot, which asks the county for the lots nobody has
 * opened before it writes (`lotsAhead.ts`). The builder's own website is a later part.
 * Pure: no React, no Supabase, no browser.
 */
import type { ParcelFacts } from '../../../supabase/functions/_shared/permitLookup'
import type { LatLng } from '../jobTravelEstimate'
import { val, plainSentence } from '../valuesInPlace'
import { PAY_NOT_FOUND, PAY_SOURCE, payWords, type PayRead } from './howTheyPay'
import { LOOKUP_FACT_LABELS, lookupValueWords, sourceWords, type BuilderLookup, type LookupStanding } from './builderLookups'
import { contactLosses, lossWords, type LossTally } from './ourLosses'
import { TIE_WORDS, plumbersUsed, plumbersUsedWords } from './plumbersUsed'
import { BAND_WORDS, permitBand, type BandKey, type FitSheet } from './permitBand'
import { builderName, skimBuilderContext, type BuilderRow } from './permitBuilders'
import { scoresMiles } from './permitCityMiles'
import { contactRecord, shortDay, shortMoney, type ContactHistory, type ResearchPermitRow, type ValueFloor } from './permitResearch'
import { skimDeck, type SkimCard, type SkimContext } from './permitSkim'

// ---------- which permits a run reads ----------

/** The two bands a robot reads. The last band is never read. */
export type NoteBand = Exclude<BandKey, 'not_fit'>
export const NOTE_BANDS: readonly NoteBand[] = ['want', 'acceptable']

/** One city's deck as the skim deals it, with the context it was scored in. */
export type NoteDeck = { city: string; cards: readonly SkimCard[]; ctx: SkimContext }

/** One city's deck from its waiting rows, built as the skim builds it (`loadSkimDecks`). */
export function noteDeck(city: string, rows: readonly ResearchPermitRow[], history: ReadonlyMap<string, ContactHistory>, office: LatLng | null, todayYmd: string, floor: ValueFloor): NoteDeck {
  const ctx: SkimContext = { todayYmd, office, history, scoreMiles: scoresMiles(city, office), ...skimBuilderContext(rows) }
  return { city, cards: skimDeck(rows, ctx, floor), ctx }
}

/** A permit a run reads, and the band it sits in. */
export type NoteTarget = { card: SkimCard; ctx: SkimContext; band: NoteBand }

/** What a run reads, in order: the first band whole, then the second. And how many the last band holds, which it leaves. */
export type NoteTargets = { want: NoteTarget[]; acceptable: NoteTarget[]; notFit: number }

export function noteTargets(decks: readonly NoteDeck[], sheet: FitSheet): NoteTargets {
  const out: NoteTargets = { want: [], acceptable: [], notFit: 0 }
  for (const { cards, ctx } of decks) {
    for (const card of cards) {
      const band = permitBand(card, ctx, sheet).band
      if (band === 'not_fit') out.notFit++
      else out[band].push({ card, ctx, band })
    }
  }
  return out
}

/**
 * The office's point as the app settings hold it: the office address when it is set, else the centre of
 * the map's default view. The same two values `resolveOfficeAnchor` reads, restated here because that file
 * holds the browser's client.
 */
export function officePointOf(officeText: string | null | undefined, mapViewText: string | null | undefined): LatLng | null {
  const lat = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= -90 && v <= 90
  const lng = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= -180 && v <= 180
  const read = (text: string | null | undefined): Record<string, unknown> | null => {
    if (text == null || text.trim() === '') return null
    try {
      const parsed: unknown = JSON.parse(text)
      return parsed != null && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null
    } catch {
      return null
    }
  }
  const office = read(officeText)
  if (office && lat(office.lat) && lng(office.lng) && typeof office.address === 'string' && office.address.trim() !== '') return { lat: office.lat, lng: office.lng }
  const view = read(mapViewText)
  if (view && lat(view.centerLat) && lng(view.centerLng) && typeof view.zoom === 'number' && Number.isFinite(view.zoom)) return { lat: view.centerLat, lng: view.centerLng }
  return null
}

// ---------- the note ----------

export type NoteFactKey = 'builder' | 'plumbers' | 'us' | 'pay' | 'call' | 'lot'

/** The facts in the order the note lists them, each with its label. */
export const NOTE_FACTS: readonly NoteFactKey[] = ['builder', 'plumbers', 'us', 'pay', 'call', 'lot']
export const NOTE_FACT_LABELS: Record<NoteFactKey, string> = { builder: 'The builder', plumbers: 'Who plumbs for them', us: 'Us and them', pay: 'How they pay', call: 'Who to call', lot: 'The lot' }

/** One fact: its words, with each value marked (`val`), and where it came from. */
export type NoteFact = { key: NoteFactKey; words: string; source: string }

/** A note as it is kept: the facts, what could not be found, and the one line a band's card says. */
export type ResearchNote = { facts: NoteFact[]; couldNotFind: string[]; line: string }

/** What a note is read from. Everything but the card is null or empty when the app holds nothing. */
export type NoteInput = {
  card: SkimCard
  todayYmd: string
  history: ReadonlyMap<string, ContactHistory>
  /** Every name's lost bids by its key (`lossesByKey`). Left out, the note says the counts alone. */
  losses?: ReadonlyMap<string, LossTally>
  /** The name's payers that have a pace of their own (`payRead`). Left out, the note says nothing of how they pay. */
  pay?: PayRead | null
  /** The name's row on Builders, over every city. */
  builder: BuilderRow | null
  /** The name's permits of the last year, as its profile reads them. */
  permits: readonly Pick<ResearchPermitRow, 'plumber' | 'plumber_permit_on'>[]
  /** What was looked up about the name. */
  lookup: BuilderLookup | null
  /** The county's record of the lot, where a person's press or the morning's robot has read it. */
  parcel: ParcelFacts | null
  /** True when the county was asked for the lot and holds no parcel at the address. Left out, an unread lot reads as not opened yet. */
  noParcel?: boolean
}

const count = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`

function citiesWords(cities: readonly string[]): string {
  if (cities.length === 0) return ''
  if (cities.length === 1) return `, all in ${val('city', cities[0] ?? '')}`
  return `, in ${val('cities', String(cities.length))} cities`
}

function builderFact(row: BuilderRow): { fact: NoteFact; short: string } {
  const permits = `${val('permits', String(row.permits))} ${row.permits === 1 ? 'permit' : 'permits'} in the last year`
  const out = [`${permits}${citiesWords(row.cities ?? [])}.`]
  const money = shortMoney(row.declared ?? null)
  if (money && (row.declared_permits ?? 0) > 0) out.push(`${val('declared', money)} declared on ${val('declared_permits', String(row.declared_permits))} of them.`)
  if (row.open > 0) out.push(`${val('open', String(row.open))} with no plumber yet.`)
  return { fact: { key: 'builder', words: out.join(' '), source: "the cities' permit feeds" }, short: `${plainSentence(permits)}.` }
}

function plumbersFact(input: NoteInput, row: BuilderRow): { fact: NoteFact; short: string | null } {
  const used = plumbersUsed(input.permits, row)
  const tie = used.tie ? TIE_WORDS[used.tie] : null
  const words = [plumbersUsedWords(used), ...(tie ? [val('tie', tie)] : [])].join(' ')
  return { fact: { key: 'plumbers', words, source: 'plumbing permits on their own permit numbers' }, short: tie }
}

function usFact(input: NoteInput): { fact: NoteFact; short: string } {
  const record = contactRecord(input.card.row.contact, input.history)
  if (record.bids === 0) {
    const words = record.onDeck ? 'No bid of ours in two years. They are on the calling deck.' : 'No bid of ours in two years.'
    return { fact: { key: 'us', words, source: record.onDeck ? 'our bids and the calling deck' : 'our bids' }, short: 'No bid of ours in two years.' }
  }
  const head = `${val('bids', String(record.bids))} ${record.bids === 1 ? 'bid' : 'bids'} in two years, ${record.won === 0 ? 'none won' : `${val('won', String(record.won))} won`}.`
  const out = [head]
  const lost = lossWords(contactLosses(input.card.row.contact, input.history, input.losses ?? new Map()))
  if (lost) out.push(lost)
  if (record.lastBidOn) out.push(`The last was ${val('last_bid', shortDay(record.lastBidOn, input.todayYmd))}.`)
  if (record.onDeck) out.push('They are on the calling deck.')
  return { fact: { key: 'us', words: out.join(' '), source: record.onDeck ? 'our bids and the calling deck' : 'our bids' }, short: plainSentence(head) }
}

function payFact(read: PayRead | null | undefined): NoteFact | null {
  const words = payWords(read)
  return words == null ? null : { key: 'pay', words, source: PAY_SOURCE }
}

/** A looked-up fact a note may say: it stands, and nobody marked it wrong. */
const says = (s: LookupStanding | null): s is LookupStanding => s != null && s.state !== 'wrong'

function callFact(lookup: BuilderLookup | null, todayYmd: string): NoteFact | null {
  if (!lookup) return null
  const person = says(lookup.person) ? lookup.person : null
  const phone = says(lookup.phone) ? lookup.phone : null
  if (!person && !phone) return null
  const out: string[] = []
  if (person) {
    const title = person.row.detail.trim()
    out.push(`${LOOKUP_FACT_LABELS.person} ${val('person', lookupValueWords(person.row))}${title ? `, ${title}` : ''}.`)
  }
  if (phone) out.push(`${LOOKUP_FACT_LABELS.phone} ${val('phone', lookupValueWords(phone.row))}.`)
  const stands = [person, phone].filter((s): s is LookupStanding => s != null)
  if (stands.some((s) => s.state === 'unchecked')) out.push('Looked up, not checked.')
  const newest = stands.reduce((a, b) => (b.row.looked_up_on > a.row.looked_up_on ? b : a))
  return { key: 'call', words: out.join(' '), source: `${sourceWords(newest.row.source_url)}, read ${shortDay(newest.row.looked_up_on, todayYmd)}` }
}

/** A lot nobody has asked the county for yet: the morning's robot has not reached it. */
export const LOT_NOT_OPENED = 'Who owns the lot. Nobody has opened it at the county yet.'
/** A lot the county was asked for and does not hold: asking again would say the same. */
export const LOT_NOT_HELD = 'Who owns the lot. The county holds no parcel at this address.'

function lotFact(parcel: ParcelFacts | null): NoteFact | null {
  const owner = (parcel?.owner ?? '').trim()
  if (!parcel || owner === '') return null
  const out = [`Owned by ${val('owner', owner)}.`]
  const built = (parcel.year_built ?? '').trim()
  if (built !== '') out.push(`A building from ${val('year_built', built)} stands on it.`)
  else if ((parcel.improvement_value ?? 0) > 0) out.push('A building stands on it.')
  else if (parcel.improvement_value === 0) out.push('Nothing stands on it by the roll.')
  return { key: 'lot', words: out.join(' '), source: "the county's record, as last read for this address" }
}

/** What the robot's one line on a band's card starts with. */
export const NOTE_LINE_HEAD = "The robot's read."

/**
 * One permit's note. A fact the app does not hold is left off and named under *Could not find*, in the
 * order the facts are listed. Our bids are always said: no bid in two years is a fact too. How a name
 * pays is said only from a payment of its own, and missed only for a name we have dealt with.
 */
export function researchNote(input: NoteInput): ResearchNote {
  const facts: NoteFact[] = []
  const couldNotFind: string[] = []
  const short: string[] = []
  const named = (input.card.row.contact ?? '').trim() !== ''

  if (input.builder) {
    const b = builderFact(input.builder)
    facts.push(b.fact)
    short.push(b.short)
    const p = plumbersFact(input, input.builder)
    facts.push(p.fact)
    if (p.short) short.push(p.short)
  } else {
    couldNotFind.push(named ? 'Other permits under this name.' : 'Who the builder is. Nobody is named on the permit.')
  }

  if (named) {
    const us = usFact(input)
    facts.push(us.fact)
    short.push(us.short)
    if (input.pay !== undefined) {
      const pay = payFact(input.pay)
      if (pay) facts.push(pay)
      // A name we never dealt with has no pace to miss: say it only for a customer of ours, or a name we have bid with.
      else if (input.pay?.customer === true || contactRecord(input.card.row.contact, input.history).bids > 0) couldNotFind.push(PAY_NOT_FOUND)
    }
  }

  const call = callFact(input.lookup, input.todayYmd)
  if (call) facts.push(call)
  else if (named) couldNotFind.push('Who to ask for, and an office phone.')

  const lot = lotFact(input.parcel)
  if (lot) facts.push(lot)
  else couldNotFind.push(input.noParcel === true ? LOT_NOT_HELD : LOT_NOT_OPENED)

  return { facts, couldNotFind, line: short.join(' ') }
}

/** A band card's one violet line: *The robot's read. 14 permits in the last year. Shops around.* Null when the note has nothing short to say. */
export function noteLineWords(note: Pick<ResearchNote, 'line'>): string | null {
  const line = note.line.trim()
  return line === '' ? null : `${NOTE_LINE_HEAD} ${line}`
}

/** The name a note is about, as Builders says it, or the permit's own line. */
export function noteNameWords(input: Pick<NoteInput, 'builder' | 'card'>): string | null {
  if (input.builder) return builderName(input.builder)
  return (input.card.row.contact ?? '').trim() || null
}

// ---------- a note as it is kept, and a run ----------

/** One row of `permit_research_notes`. */
export type NoteRow = {
  permit_id: string
  builder_key: string | null
  band: NoteBand
  facts: NoteFact[]
  could_not_find: string[]
  line: string
  read_at: string
}

const isFactKey = (v: unknown): v is NoteFactKey => typeof v === 'string' && (NOTE_FACTS as readonly string[]).includes(v)

/** A kept row read back as a note. A fact this build does not know is left out, so an older screen still draws a newer note. */
export function noteOfRow(row: Pick<NoteRow, 'facts' | 'could_not_find' | 'line'>): ResearchNote {
  const facts = (Array.isArray(row.facts) ? row.facts : []).filter((f): f is NoteFact => f != null && typeof f === 'object' && isFactKey((f as NoteFact).key) && typeof (f as NoteFact).words === 'string' && typeof (f as NoteFact).source === 'string')
  const couldNotFind = (Array.isArray(row.could_not_find) ? row.could_not_find : []).filter((w): w is string => typeof w === 'string' && w.trim() !== '')
  return { facts, couldNotFind, line: typeof row.line === 'string' ? row.line : '' }
}

/** One row of `permit_research_runs`: how many each band held and how many of them a run read. */
export type RunRow = {
  ran_at: string
  want: number
  want_read: number
  acceptable: number
  acceptable_read: number
  not_fit: number
  ms: number
  error: string | null
  /** The lots the run asked the county for, how many of them the county held, and how many wait for the next run (`lotsAhead.ts`). Absent on a row kept before the lots were read ahead. */
  lots_asked?: number
  lots_found?: number
  lots_waiting?: number
}

/** How many of each band a run leaves for the next one. */
export function runWaiting(run: Pick<RunRow, 'want' | 'want_read' | 'acceptable' | 'acceptable_read'>): number {
  return Math.max(0, run.want - run.want_read) + Math.max(0, run.acceptable - run.acceptable_read)
}

/**
 * The count on the page: how many a robot read and how many wait. *A robot read 12 of 12 in We want it
 * and 30 of 41 in Acceptable. 11 wait for the next run.* A run that failed says so with its reason.
 */
export function runWords(run: RunRow): string {
  if (run.error) return `The robot's last read did not finish: ${run.error}`
  const band = (key: NoteBand, read: number, of: number): string => `${val(`${key}_read`, String(read))} of ${val(key, String(of))} in ${BAND_WORDS[key]}`
  const read = `A robot read ${band('want', run.want_read, run.want)} and ${band('acceptable', run.acceptable_read, run.acceptable)}.`
  const waiting = runWaiting(run)
  return waiting === 0 ? read : `${read} ${val('waiting', String(waiting))} ${waiting === 1 ? 'waits' : 'wait'} for the next run.`
}

/** What one run's answer says it did, for the function's log line and a dry run. */
export function runSummary(run: Pick<RunRow, 'want' | 'want_read' | 'acceptable' | 'acceptable_read' | 'not_fit'>): string {
  return `${count(run.want_read + run.acceptable_read, 'note')}: ${run.want_read} of ${run.want} in ${BAND_WORDS.want}, ${run.acceptable_read} of ${run.acceptable} in ${BAND_WORDS.acceptable}, ${run.not_fit} in ${BAND_WORDS.not_fit} left unread.`
}
