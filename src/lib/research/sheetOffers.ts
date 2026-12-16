/**
 * Permits, the answers teach the sheet (punch list #464, step 5): the change a pattern offers. Past a
 * handful of disagreements that agree with each other, the sheet offers the one number that would have
 * agreed with them. A person makes the change. It is kept as any number on the sheet is, with its Undo.
 *
 * An offer is made only where the sheet has one number that answers the pattern: the miles, the size,
 * the days since a permit was filed, the bids with none won. It is offered only when the sheet would
 * keep the number, and only when it would settle a handful of the pattern's own disagreements. A person
 * may leave an offer, and it stays left on that device until the pattern grows.
 *
 * Nobody was asked how many make a handful, what number an offer sets, or what *Leave it* remembers.
 * Each is one constant or one function here. Pure: no React, no Supabase.
 */
import { val } from '../valuesInPlace'
import { BAND_WORDS, type FitSheet } from './permitBand'
import { contactRecord } from './permitResearch'
import { sheetNumber, sheetNumberWords, sheetRefusal, withSheetNumber, type SheetNumberKey } from './permitSheet'
import { daysBetween } from './permitSkim'
import { lessonKeyOf, sheetDisagreements, type Disagreement, type LessonPattern } from './sheetLessons'

/** How many disagreements of one pattern make a change worth offering. */
export const OFFER_HANDFUL = 5

export type SheetOffer = {
  patternKey: string
  key: SheetNumberKey
  /** The offered number, in the sheet's own unit. */
  value: number
  /** How many of the pattern's disagreements the change would settle. */
  settles: number
  /** What the sheet says now and what the answers say, each value marked. */
  words: string
  /** The press, named for the change: *Set Acceptable to 20 miles*. */
  label: string
}

const known = (values: readonly (number | null | undefined)[]): number[] => values.filter((v): v is number => v != null && Number.isFinite(v))
const down = (value: number, step: number): number => Math.floor(value / step) * step
const up = (value: number, step: number): number => Math.ceil(value / step) * step
/** A round step for dollars: $5k under $100k, $50k under $1M, $250k past it. */
const moneyStep = (usd: number): number => (usd < 100_000 ? 5_000 : usd < 1_000_000 ? 50_000 : 250_000)

/** The number a pattern points at and the value that would have agreed with every permit in it. Null where the sheet has no one number for the pattern. */
function candidate(patternKey: string, group: readonly Disagreement[], sheet: FitSheet): { key: SheetNumberKey; value: number } | null {
  const miles = known(group.map((d) => d.answer.card.miles))
  const dollars = known(group.map((d) => d.answer.card.row.declared_value))
  switch (patternKey) {
    // Passed as too far: We want it should end short of the nearest of them.
    case 'pass:too_far':
      return miles.length > 0 ? { key: 'want_miles', value: down(Math.min(...miles) - 1, 5) } : null
    // Passed as too small: We want it should start above the largest of them.
    case 'pass:too_small': {
      if (dollars.length === 0) return null
      const top = Math.max(...dollars)
      return { key: 'want_usd', value: up(top + 1, moneyStep(top)) }
    }
    // Kept though under the size for Acceptable: Acceptable should start at the smallest of them.
    case 'keep:size': {
      if (dollars.length === 0) return null
      const low = Math.min(...dollars)
      return { key: 'acceptable_usd', value: Math.max(1_000, down(low, low < 5_000 ? 1_000 : moneyStep(low))) }
    }
    // Kept though past the miles for Acceptable: Acceptable should reach the farthest of them.
    case 'keep:distance':
      return miles.length > 0 ? { key: 'acceptable_miles', value: up(Math.max(...miles), 5) } : null
    // Kept though filed too long ago: the days should reach the oldest of them.
    case 'keep:timing': {
      const ages = known(group.map((d) => daysBetween(d.answer.card.row.filed_on, d.answer.ctx.todayYmd)))
      return ages.length > 0 ? { key: 'fresh_days', value: up(Math.max(...ages), 5) } : null
    }
    // Kept though the builder reads cold: the bids with none won should pass the most any of them has.
    case 'keep:builder': {
      const bids = group.map((d) => contactRecord(d.answer.card.row.contact, d.answer.ctx.history).bids)
      return bids.length > 0 && Math.max(...bids) >= sheet.coldBids ? { key: 'cold_bids', value: Math.max(...bids) + 1 } : null
    }
    default:
      return null
  }
}

const UNIT: Partial<Record<SheetNumberKey, string>> = { want_miles: ' miles', acceptable_miles: ' miles' }
const numberWords = (key: SheetNumberKey, value: number): string => `${sheetNumberWords(key, value)}${UNIT[key] ?? ''}`

function offerWords(key: SheetNumberKey, now: number, offered: number): string {
  const was = val('was', numberWords(key, now))
  const next = val('now', numberWords(key, offered))
  switch (key) {
    case 'want_miles':
      return `The sheet says ${BAND_WORDS.want} reaches ${was}. The answers say it ends nearer ${next}.`
    case 'acceptable_miles':
      return `The sheet says ${BAND_WORDS.acceptable} reaches ${was}. The answers say it reaches nearer ${next}.`
    case 'want_usd':
      return `The sheet says ${BAND_WORDS.want} starts at ${was}. The answers say it starts nearer ${next}.`
    case 'acceptable_usd':
      return `The sheet says ${BAND_WORDS.acceptable} starts at ${was}. The answers say it starts nearer ${next}.`
    case 'fresh_days':
      return `The sheet says a permit is too old after ${was} days. The answers say nearer ${next}.`
    case 'cold_bids':
      return `The sheet says a builder is cold at ${was} bids with none won. The answers say nearer ${next}.`
    default:
      return `The sheet says ${was}. The answers say nearer ${next}.`
  }
}

function offerLabel(key: SheetNumberKey, offered: number): string {
  const words = numberWords(key, offered)
  switch (key) {
    case 'want_miles':
    case 'want_usd':
      return `Set ${BAND_WORDS.want} to ${words}`
    case 'acceptable_miles':
    case 'acceptable_usd':
      return `Set ${BAND_WORDS.acceptable} to ${words}`
    case 'fresh_days':
      return `Set too old to ${words} days`
    case 'cold_bids':
      return `Set cold to ${words} bids`
    default:
      return `Set it to ${words}`
  }
}

/**
 * The change a pattern offers, or null: too few to act on, no one number on the sheet for it, a number
 * the sheet would refuse, the number the sheet already holds, or a change that would not settle a
 * handful of the pattern's own disagreements.
 */
export function sheetOffer(pattern: Pick<LessonPattern, 'key' | 'count'>, disagreements: readonly Disagreement[], sheet: FitSheet): SheetOffer | null {
  if (pattern.count < OFFER_HANDFUL) return null
  const group = disagreements.filter((d) => lessonKeyOf(d) === pattern.key)
  const pick = candidate(pattern.key, group, sheet)
  if (!pick) return null
  const now = sheetNumber(sheet, pick.key)
  if (pick.value === now || sheetRefusal(sheet, pick.key, pick.value) != null) return null
  const after = withSheetNumber(sheet, pick.key, pick.value)
  const settles = group.length - sheetDisagreements(group.map((d) => d.answer), after).length
  if (settles < OFFER_HANDFUL) return null
  return { patternKey: pattern.key, key: pick.key, value: pick.value, settles, words: offerWords(pick.key, now, pick.value), label: offerLabel(pick.key, pick.value) }
}

/** What a pattern with too few to act on says. Empty for a pattern with a handful. */
export function tooFewWords(pattern: Pick<LessonPattern, 'count'>): string {
  return pattern.count < OFFER_HANDFUL ? `No change is offered for ${val('count', String(pattern.count))}.` : ''
}

/** What a left offer says in its place. */
export const OFFER_LEFT_WORDS = 'Left as it is. Change the number on the sheet above at any time.'

// ---------- Leave it: what a device remembers ----------

/** A pattern key to the offer left on it: its number, its value and the pattern's count when it was left. */
export type LeftOffers = Record<string, string>

const leftMark = (offer: Pick<SheetOffer, 'key' | 'value'>, count: number): string => `${offer.key}:${offer.value}:${count}`

/** A person pressed Leave it on this offer, with the pattern at this count. */
export function withLeftOffer(left: LeftOffers, offer: Pick<SheetOffer, 'patternKey' | 'key' | 'value'>, count: number): LeftOffers {
  return { ...left, [offer.patternKey]: leftMark(offer, count) }
}

/** Is this offer the one that was left? A pattern that grew, or an offer of another number, is asked again. */
export function isOfferLeft(left: LeftOffers, offer: Pick<SheetOffer, 'patternKey' | 'key' | 'value'>, count: number): boolean {
  return left[offer.patternKey] === leftMark(offer, count)
}

/** What a device kept, read back. Anything it cannot read is nothing left. */
export function parseLeftOffers(raw: string | null): LeftOffers {
  if (!raw) return {}
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    const out: LeftOffers = {}
    for (const [k, v] of Object.entries(parsed)) if (typeof v === 'string') out[k] = v
    return out
  } catch {
    return {}
  }
}
