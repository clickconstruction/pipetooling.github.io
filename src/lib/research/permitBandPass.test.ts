import { describe, expect, it } from 'vitest'
import type { ContactHistory, ResearchPermitRow } from './permitResearch'
import { skimScore, type SkimContext } from './permitSkim'
import { TODAYS_SHEET, permitBand } from './permitBand'
import { BAND_PASS_CODE, BAND_PASS_WORDS, bandHeldHeadWords, bandHeldLineWords, bandPassHeadWords, bandPassLabel, lastBandPass } from './permitBandPass'

// Every name, street and number here is made up.
function row(over: Partial<ResearchPermitRow> = {}): ResearchPermitRow {
  return {
    id: 'p1',
    city: 'San Antonio',
    source: 'sa-applied',
    permit_number: 'COM-PRJ-APP26-00000001',
    permit_type: 'Commercial Project Application',
    stage: 'applied',
    residential: false,
    work_type: 'New commercial',
    project_name: null,
    address: '100 SAMPLE ST',
    zip: '78245',
    lat: 29.5,
    lng: -98.6,
    submitted_on: '2026-11-06',
    issued_on: null,
    filed_on: '2026-11-06',
    declared_value: 2_100_000,
    area_sf: 18_400,
    contact: 'Northgate Commercial',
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

const office = { lat: 29.42, lng: -98.49 }
const won: ContactHistory = { key: 'ridgewaybuilders', bids: 5, won: 3, last_bid_on: '2026-06-01', on_deck: false }
const ctx: SkimContext = { todayYmd: '2026-11-10', office, history: new Map([[won.key, won]]) }
const card = (over: Partial<ResearchPermitRow>) => skimScore(row(over), ctx)

// Site work alone is the last band's kind of work, and a small one has nothing arguing for it.
const plain = card({ id: 'a', work_type: 'Commercial site work', declared_value: 60_000, area_sf: null, address: '200 SAMPLE ST' })
const small = card({ id: 'b', work_type: 'Commercial remodel', declared_value: 12_000, area_sf: null, address: '300 SAMPLE ST' })
const wonWith = card({ id: 'c', work_type: 'Commercial site work', declared_value: 60_000, area_sf: null, contact: 'Ridgeway Builders' })
const large = card({ id: 'd', work_type: 'Commercial site work', declared_value: 3_400_000, area_sf: null, contact: 'Calder & Finch' })
const wanted = card({ id: 'e' })

describe('one press for the last band (punch list #464, step 3)', () => {
  it('passes what is plainly in the band, each with the line that put it there', () => {
    const { pass, held } = lastBandPass([plain, small], ctx)
    expect(held).toEqual([])
    expect(pass.map((p) => p.card.row.id)).toEqual(['a', 'b'])
    expect(pass[0]!.reason).toBe('Passed on the skim: likely not a fit. Site work alone.')
    expect(pass[1]!.reason).toBe('Passed on the skim: likely not a fit. Under $25k.')
    expect(pass.every((p) => p.reason.startsWith(BAND_PASS_WORDS))).toBe(true)
    expect(BAND_PASS_CODE).toBe('likely_not_a_fit')
  })

  it('holds back a builder we won with and a size we want, each with why', () => {
    const { pass, held } = lastBandPass([plain, wonWith, large], ctx)
    expect(pass.map((p) => p.card.row.id)).toEqual(['a'])
    expect(held.map((h) => bandHeldLineWords(h))).toEqual(['Ridgeway Builders. Held: a builder we won with.', 'Calder & Finch. Held: $3.4M declared.'])
  })

  it('leaves a card of another band in neither list, so the two add up to the band', () => {
    const cards = [wanted, plain, wonWith, small]
    const { pass, held } = lastBandPass(cards, ctx)
    const inBand = cards.filter((c) => permitBand(c, ctx).band === 'not_fit').length
    expect(pass.length + held.length).toBe(inBand)
    expect([...pass.map((p) => p.card.row.id), ...held.map((h) => h.card.row.id)]).not.toContain('e')
  })

  it('reads the sheet as it stands, so a number somebody kept moves what is held', () => {
    // With We want it starting at $5M, the $3.4M permit has no size arguing for it.
    const { pass, held } = lastBandPass([large], ctx, { ...TODAYS_SHEET, wantUsd: 5_000_000 })
    expect(held).toEqual([])
    expect(pass.map((p) => p.card.row.id)).toEqual(['d'])
  })

  it('names a held permit by its address when nobody is named on it', () => {
    const nobody = card({ id: 'f', work_type: 'Commercial site work', declared_value: 3_400_000, area_sf: null, contact: null, address: '400 SAMPLE ST' })
    expect(lastBandPass([nobody], ctx).held[0]!.name).toBe('400 SAMPLE ST')
  })

  it('says the count on the press, and is dead when nothing is ready', () => {
    expect(bandPassHeadWords(13)).toBe('13 permits are likely not a fit.')
    expect(bandPassHeadWords(1)).toBe('1 permit is likely not a fit.')
    expect(bandPassLabel(11, 2)).toEqual({ label: 'Pass 11 of 13', dead: false })
    expect(bandPassLabel(13, 0)).toEqual({ label: 'Pass 13', dead: false })
    expect(bandPassLabel(0, 2)).toEqual({ label: 'Pass', dead: true })
    expect(bandHeldHeadWords(11, 2)).toBe('Held back for a look, 2:')
    expect(bandHeldHeadWords(0, 2)).toBe('Nothing here is ready to pass. Held back for a look, 2:')
    expect(bandHeldHeadWords(13, 0)).toBeNull()
  })
})
