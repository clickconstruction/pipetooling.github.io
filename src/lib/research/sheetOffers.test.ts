import { describe, expect, it } from 'vitest'
import { plainSentence } from '../valuesInPlace'
import { TODAYS_SHEET, type FitSheet } from './permitBand'
import type { ContactHistory, ResearchPermitRow } from './permitResearch'
import { withSheetNumber } from './permitSheet'
import { skimScore, type PassReasonCode, type SkimContext } from './permitSkim'
import { lessonPatterns, sheetDisagreements, type SheetAnswer } from './sheetLessons'
import { OFFER_HANDFUL, isOfferLeft, parseLeftOffers, sheetOffer, tooFewWords, withLeftOffer } from './sheetOffers'

// Every name, street and number here is made up.
function row(id: string, over: Partial<ResearchPermitRow> = {}): ResearchPermitRow {
  return {
    id,
    city: 'San Antonio',
    source: 'sa-applied',
    permit_number: `COM-${id}`,
    permit_type: 'Commercial Project Application',
    stage: 'applied',
    residential: false,
    work_type: 'New commercial',
    project_name: null,
    address: `${id} SAMPLE ST`,
    zip: '78245',
    lat: 29.5,
    lng: -98.6,
    submitted_on: '2026-11-06',
    issued_on: null,
    filed_on: '2026-11-06',
    declared_value: 2_100_000,
    area_sf: 18_400,
    contact: 'Ridgeway Builders',
    plumber: null,
    plumber_permit_on: null,
    verdict: null,
    verdict_reason: null,
    verdict_look_again_on: null,
    verdict_prospect_id: null,
    verdict_by: null,
    verdict_by_name: null,
    verdict_at: null,
    ...over,
  }
}
const won: ContactHistory = { key: 'ridgewaybuilders', bids: 5, won: 3, last_bid_on: '2026-06-01', on_deck: false }
const cold: ContactHistory = { key: 'coldwaterconstruction', bids: 4, won: 0, last_bid_on: '2026-06-01', on_deck: false }
const ctx: SkimContext = { todayYmd: '2026-11-10', office: { lat: 29.42, lng: -98.49 }, history: new Map([[won.key, won], [cold.key, cold]]) }

function answered(id: string, answer: 'keep' | 'pass', reasonCode: PassReasonCode | null, over: Partial<ResearchPermitRow> = {}, in_: SkimContext = ctx): SheetAnswer {
  return { card: skimScore(row(id, over), in_), ctx: in_, answer, reasonCode }
}
const many = (n: number, make: (id: string, at: number) => SheetAnswer): SheetAnswer[] => Array.from({ length: n }, (_, at) => make(String(100 + at), at))

/** The first pattern's offer, as the screen asks for it. */
function offerOf(answers: SheetAnswer[], sheet: FitSheet = TODAYS_SHEET) {
  const found = sheetDisagreements(answers, sheet)
  const pattern = lessonPatterns(found)[0]!
  return { pattern, offer: sheetOffer(pattern, found, sheet) }
}

describe('the change a pattern offers (punch list #464, step 5)', () => {
  it('offers nothing for fewer than a handful, and says so', () => {
    const { pattern, offer } = offerOf(many(OFFER_HANDFUL - 1, (id) => answered(id, 'keep', null, { declared_value: 12_000, area_sf: null })))
    expect(offer).toBeNull()
    expect(plainSentence(tooFewWords(pattern))).toBe('No change is offered for 4.')
    expect(tooFewWords({ count: OFFER_HANDFUL })).toBe('')
  })

  it('offers Acceptable a lower start where a handful under it were kept', () => {
    const { offer } = offerOf(many(5, (id, at) => answered(id, 'keep', null, { declared_value: 12_000 + at * 2_000, area_sf: null })))
    expect(offer).toMatchObject({ patternKey: 'keep:size', key: 'acceptable_usd', value: 10_000, settles: 5, label: 'Set Acceptable to $10k' })
    expect(plainSentence(offer!.words)).toBe('The sheet says Acceptable starts at $25k. The answers say it starts nearer $10k.')
  })

  it('offers We want it a higher start where a handful over it were passed as too small', () => {
    // No area on the permit, so its declared value alone made it wanted.
    const { offer } = offerOf(many(6, (id, at) => answered(id, 'pass', 'too_small', { declared_value: 300_000 + at * 20_000, area_sf: null })))
    expect(offer).toMatchObject({ patternKey: 'pass:too_small', key: 'want_usd', value: 450_000, settles: 6, label: 'Set We want it to $450k' })
    expect(plainSentence(offer!.words)).toBe('The sheet says We want it starts at $250k. The answers say it starts nearer $450k.')
  })

  it('offers no size where the area, not the dollars, made the permits wanted', () => {
    // 18,400 sq ft each: a higher start in dollars would settle none of them.
    expect(offerOf(many(6, (id, at) => answered(id, 'pass', 'too_small', { declared_value: 300_000 + at * 20_000 }))).offer).toBeNull()
  })

  it('offers We want it a shorter reach where a handful inside it were passed as too far', () => {
    const { offer } = offerOf(many(5, (id) => answered(id, 'pass', 'too_far')))
    const miles = answered('x', 'pass', 'too_far').card.miles!
    expect(miles).toBeGreaterThan(5)
    expect(miles).toBeLessThanOrEqual(15)
    const reach = Math.floor((miles - 1) / 5) * 5
    expect(offer).toMatchObject({ patternKey: 'pass:too_far', key: 'want_miles', value: reach, settles: 5, label: `Set We want it to ${reach} miles` })
    expect(plainSentence(offer!.words)).toBe(`The sheet says We want it reaches 15 miles. The answers say it ends nearer ${reach} miles.`)
  })

  it('offers Acceptable a longer reach where a handful past it were kept', () => {
    const out = { lat: 30.4, lng: -99.6 }
    const miles = answered('x', 'keep', null, out).card.miles!
    const reach = Math.ceil(miles / 5) * 5
    const { offer } = offerOf(many(5, (id) => answered(id, 'keep', null, out)))
    expect(offer).toMatchObject({ patternKey: 'keep:distance', key: 'acceptable_miles', value: reach, settles: 5, label: `Set Acceptable to ${reach} miles` })
  })

  it('offers more days where a handful filed too long ago were kept', () => {
    const late = { ...ctx, todayYmd: '2027-01-05' } // 60 days after the filing
    const { offer } = offerOf(many(5, (id) => answered(id, 'keep', null, {}, late)))
    expect(offer).toMatchObject({ patternKey: 'keep:timing', key: 'fresh_days', value: 60, settles: 5, label: 'Set too old to 60 days' })
    expect(plainSentence(offer!.words)).toBe('The sheet says a permit is too old after 45 days. The answers say nearer 60.')
  })

  it('offers more bids where a handful for a cold builder were kept, and none where the builder is marked Avoid', () => {
    const { offer } = offerOf(many(5, (id) => answered(id, 'keep', null, { contact: 'Coldwater Construction' })))
    expect(offer).toMatchObject({ patternKey: 'keep:builder', key: 'cold_bids', value: 5, settles: 5, label: 'Set cold to 5 bids' })
    const avoided = many(5, (id) => answered(id, 'keep', null, { contact: 'Coldwater Construction' }, { ...ctx, marks: new Map([[id, 'avoid']]) }))
    expect(offerOf(avoided).offer).toBeNull()
  })

  it('offers nothing where the sheet has no one number for the pattern', () => {
    expect(offerOf(many(6, (id) => answered(id, 'pass', 'not_our_work'))).offer).toBeNull()
    expect(offerOf(many(6, (id) => answered(id, 'pass', 'not_this_builder'))).offer).toBeNull()
    expect(offerOf(many(6, (id) => answered(id, 'pass', null))).offer).toBeNull()
    expect(offerOf(many(6, (id) => answered(id, 'keep', null, { work_type: 'Commercial site work' }))).offer).toBeNull()
  })

  it('offers nothing the sheet would refuse', () => {
    // A sheet whose We want it ends at 4 miles: these permits are Acceptable there.
    const tight = withSheetNumber(withSheetNumber(TODAYS_SHEET, 'want_miles', 4), 'acceptable_miles', 5)
    const near = many(5, (id) => answered(id, 'pass', 'too_far'))
    // Under this sheet the permits are not in We want it at all, so nothing disagrees.
    expect(sheetDisagreements(near, tight)).toHaveLength(0)
    // A reach of zero miles is no number the sheet keeps.
    const atDoor = many(5, (id) => answered(id, 'pass', 'too_far', { lat: 29.43, lng: -98.5 }))
    expect(atDoor[0]!.card.miles).toBeLessThanOrEqual(5)
    expect(offerOf(atDoor).offer).toBeNull()
  })
})

describe('Leave it, on a device', () => {
  const offer = { patternKey: 'keep:size', key: 'acceptable_usd' as const, value: 10_000 }

  it('stays left while the pattern and the offer are the same, and is asked again when either moves', () => {
    const left = withLeftOffer({}, offer, 5)
    expect(isOfferLeft(left, offer, 5)).toBe(true)
    expect(isOfferLeft(left, offer, 6)).toBe(false)
    expect(isOfferLeft(left, { ...offer, value: 5_000 }, 5)).toBe(false)
    expect(isOfferLeft(left, { ...offer, patternKey: 'keep:distance' }, 5)).toBe(false)
    expect(isOfferLeft({}, offer, 5)).toBe(false)
  })

  it('reads back what it kept, and nothing from what it cannot read', () => {
    const left = withLeftOffer({}, offer, 5)
    expect(parseLeftOffers(JSON.stringify(left))).toEqual(left)
    expect(parseLeftOffers(null)).toEqual({})
    expect(parseLeftOffers('not json')).toEqual({})
    expect(parseLeftOffers('[1,2]')).toEqual({})
    expect(parseLeftOffers('{"keep:size":7}')).toEqual({})
  })
})
