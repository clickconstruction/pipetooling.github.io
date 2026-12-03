/**
 * Permits, the three bands (punch list #464, step 1): what we want, written once, and every permit on
 * the skim read against it. A sheet has one line a subject: the kind of work, the size, the distance,
 * the builder, the timing, and the names that are never a fit. Each line puts a permit in one of three
 * bands, and the permit lands in the lowest band any one line puts it in. A line that cannot tell, such
 * as a permit with no value declared, puts it nowhere and says what is missing.
 *
 * The sheet is a constant here, today's rules as `skimScore` weighs them, so the day this ships nothing
 * sorts differently: the deck's order is still the score's. Step 2 reads the sheet from a table.
 * Pure: no React, no Supabase.
 */
import { contactRecord, shortMoney, sqFtWords } from './permitResearch'
import { daysBetween, type SkimCard, type SkimContext } from './permitSkim'

export type BandKey = 'want' | 'acceptable' | 'not_fit'

/** Best first: the order the three presses stand in, and the order a lower band is found in. */
export const BANDS: readonly BandKey[] = ['want', 'acceptable', 'not_fit']

/** The owner's own three names. */
export const BAND_WORDS: Record<BandKey, string> = { want: 'We want it', acceptable: 'Acceptable', not_fit: 'Likely not a fit' }

/** What we want, as numbers and picks. A kind of work is written as the cities write it, in lower case. */
export type FitSheet = {
  wantKinds: readonly string[]
  acceptableKinds: readonly string[]
  notFitKinds: readonly string[]
  /** We want it starts at this declared value, or at this area. */
  wantUsd: number
  wantSqFt: number
  /** Acceptable starts at this declared value. Under it is likely not a fit. */
  acceptableUsd: number
  /** We want it ends at these miles from the office, and Acceptable at these. Past them is likely not a fit. */
  wantMiles: number
  acceptableMiles: number
  /** This many bids priced with none won puts a builder in the last band. */
  coldBids: number
  /** A permit filed longer ago than this many days is likely not a fit. */
  freshDays: number
  /** Never, whatever else: a name that only files permits for others. */
  neverFilesForOthers: boolean
}

/** Today's rules, read out of `skimScore`: the sheet's first fill. */
export const TODAYS_SHEET: FitSheet = {
  wantKinds: ['new commercial'],
  acceptableKinds: ['commercial addition', 'commercial remodel'],
  notFitKinds: ['commercial site work'],
  wantUsd: 250_000,
  wantSqFt: 5000,
  acceptableUsd: 25_000,
  wantMiles: 15,
  acceptableMiles: 50,
  coldBids: 3,
  freshDays: 45,
  neverFilesForOthers: true,
}

/** The sheet's lines, in the order the sheet lists them. */
export type SheetLine = 'kind' | 'size' | 'distance' | 'builder' | 'timing' | 'never'
export const SHEET_LINES: readonly SheetLine[] = ['kind', 'size', 'distance', 'builder', 'timing', 'never']

/** One line's reading of one permit: the band it puts the permit in, or null when it cannot tell, and its words. */
export type LineReading = { line: SheetLine; band: BandKey | null; words: string[]; flag: boolean }

/** A permit read against the sheet. */
export type PermitBand = {
  band: BandKey
  /** The lines that put it in its band, for a press that passes a band and says why. Empty in *We want it*. */
  lowest: SheetLine[]
  fits: string[]
  missing: string[]
  watch: string[]
}

const KIND_WORDS: Record<string, string> = {
  'new commercial': 'A new building.',
  'commercial addition': 'An addition, not a new building.',
  'commercial remodel': 'A remodel, not a new building.',
  'commercial site work': 'Site work alone.',
}

function kindLine(card: SkimCard, sheet: FitSheet): LineReading {
  const work = (card.row.work_type ?? '').trim().toLowerCase()
  const words = KIND_WORDS[work] ? [KIND_WORDS[work]] : []
  const band: BandKey | null = sheet.wantKinds.includes(work) ? 'want' : sheet.acceptableKinds.includes(work) ? 'acceptable' : sheet.notFitKinds.includes(work) ? 'not_fit' : null
  return { line: 'kind', band, words: band ? words : [], flag: false }
}

function sizeLine(card: SkimCard, sheet: FitSheet): LineReading {
  const value = card.row.declared_value
  const money = shortMoney(value)
  const area = card.row.area_sf != null && Number.isFinite(card.row.area_sf) && card.row.area_sf >= 50 ? card.row.area_sf : null
  if (value != null && money && value >= sheet.wantUsd) return { line: 'size', band: 'want', words: [`${money} declared.`], flag: false }
  if (area != null && area >= sheet.wantSqFt) return { line: 'size', band: 'want', words: [`${sqFtWords(area)}.`], flag: false }
  const noArea = area == null ? ['No area on the permit.'] : []
  if (value == null || !money) return { line: 'size', band: null, words: ['No value declared.'], flag: false }
  if (value >= sheet.acceptableUsd) return { line: 'size', band: 'acceptable', words: [`Under ${shortMoney(sheet.wantUsd)}.`, ...noArea], flag: false }
  return { line: 'size', band: 'not_fit', words: [`Under ${shortMoney(sheet.acceptableUsd)}.`], flag: false }
}

function distanceLine(card: SkimCard, ctx: SkimContext, sheet: FitSheet): LineReading {
  // A city the whole of which is a long drive keeps its miles on the card and off the score, and off the band.
  if (ctx.scoreMiles === false) return { line: 'distance', band: null, words: [], flag: false }
  const miles = card.miles
  if (miles == null) return { line: 'distance', band: null, words: ['No point on the map.'], flag: false }
  const words = [`${miles} mile${miles === 1 ? '' : 's'} out.`]
  return { line: 'distance', band: miles <= sheet.wantMiles ? 'want' : miles <= sheet.acceptableMiles ? 'acceptable' : 'not_fit', words, flag: false }
}

function builderLine(card: SkimCard, ctx: SkimContext, sheet: FitSheet): LineReading {
  if (card.mark === 'avoid') return { line: 'builder', band: 'not_fit', words: ['A builder marked Avoid.'], flag: true }
  if (!(card.row.contact ?? '').trim()) return { line: 'builder', band: null, words: ['Nobody is named on the permit.'], flag: false }
  const record = contactRecord(card.row.contact, ctx.history)
  if (record.won > 0) return { line: 'builder', band: 'want', words: [card.mark === 'good' ? 'A builder we won with, marked Good.' : 'A builder we won with.'], flag: false }
  if (card.mark === 'good') return { line: 'builder', band: 'want', words: ['A builder marked Good.'], flag: false }
  if (record.bids >= sheet.coldBids) return { line: 'builder', band: 'not_fit', words: [`${record.bids} bids priced and none won.`], flag: true }
  if (record.bids > 0) return { line: 'builder', band: 'acceptable', words: ['Bid, not yet won.'], flag: false }
  return { line: 'builder', band: 'acceptable', words: ['New to us. No bid on file.'], flag: false }
}

function timingLine(card: SkimCard, ctx: SkimContext, sheet: FitSheet): LineReading {
  const age = daysBetween(card.row.filed_on, ctx.todayYmd)
  if (age != null && age > sheet.freshDays) return { line: 'timing', band: 'not_fit', words: [`Filed ${age} days ago.`], flag: false }
  if (card.row.stage === 'applied') return { line: 'timing', band: 'want', words: ['Applied, not yet issued.'], flag: false }
  if (age == null) return { line: 'timing', band: null, words: [], flag: false }
  return { line: 'timing', band: 'acceptable', words: ['Already issued.'], flag: false }
}

function neverLine(card: SkimCard, ctx: SkimContext, sheet: FitSheet): LineReading {
  if (sheet.neverFilesForOthers && ctx.filesForOthers?.has(card.row.id)) return { line: 'never', band: 'not_fit', words: ['The name only files permits for others.'], flag: true }
  return { line: 'never', band: null, words: [], flag: false }
}

/** Every line's reading of one permit, in the sheet's order. */
export function sheetReadings(card: SkimCard, ctx: SkimContext, sheet: FitSheet = TODAYS_SHEET): LineReading[] {
  // A name that only files for others is not the builder: the Never line speaks for it, and the builder line is left out.
  const never = neverLine(card, ctx, sheet)
  const builder: LineReading = never.band ? { line: 'builder', band: null, words: [], flag: false } : builderLine(card, ctx, sheet)
  return [kindLine(card, sheet), sizeLine(card, sheet), distanceLine(card, ctx, sheet), builder, timingLine(card, ctx, sheet), never]
}

/**
 * The band a permit lands in and its three lines. *Fits* is every line at We want it, and that no
 * plumber is on it yet, which is true of every card on the skim. *Missing* is every line below that,
 * and what the permit does not say. *Watch for* is the red flags: our own Avoid, bids priced and none
 * won, a name that only files for others.
 */
export function permitBand(card: SkimCard, ctx: SkimContext, sheet: FitSheet = TODAYS_SHEET): PermitBand {
  const readings = sheetReadings(card, ctx, sheet)
  let band: BandKey = 'want'
  for (const r of readings) if (r.band && BANDS.indexOf(r.band) > BANDS.indexOf(band)) band = r.band
  const fits = readings.filter((r) => r.band === 'want').flatMap((r) => r.words)
  fits.push('No plumber yet.')
  return {
    band,
    lowest: band === 'want' ? [] : readings.filter((r) => r.band === band).map((r) => r.line),
    fits,
    missing: readings.filter((r) => !r.flag && r.band !== 'want').flatMap((r) => r.words),
    watch: readings.filter((r) => r.flag).flatMap((r) => r.words),
  }
}

/** A line as the card says it: its facts, or *None.* */
export function bandLineWords(facts: readonly string[]): string {
  return facts.length > 0 ? facts.join(' ') : 'None.'
}

export type BandCounts = Record<BandKey, number>

/** How many permits each band holds. The three add up to the deck. */
export function bandCounts(bands: Iterable<Pick<PermitBand, 'band'>>): BandCounts {
  const out: BandCounts = { want: 0, acceptable: 0, not_fit: 0 }
  for (const b of bands) out[b.band]++
  return out
}

/** The caught-up words of one band that a person pressed and emptied, or that held nothing. */
export function bandEmptyWords(band: BandKey, second: boolean): string {
  return `Nothing waiting on a ${second ? 'second look' : 'skim'} in ${BAND_WORDS[band]}.`
}
