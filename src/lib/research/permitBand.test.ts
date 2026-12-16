import { describe, expect, it } from 'vitest'
import { hintFor, type ContactHistory, type ResearchPermitRow } from './permitResearch'
import { skimDeck, skimScore, type SkimContext } from './permitSkim'
import { BANDS, BAND_WORDS, TODAYS_SHEET, bandCounts, bandEmptyWords, bandLineWords, permitBand, sheetReadings, type FitSheet } from './permitBand'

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

const office = { lat: 29.42, lng: -98.49 }
const won: ContactHistory = { key: 'ridgewaybuilders', bids: 5, won: 3, last_bid_on: '2026-06-01', on_deck: false }
const seen: ContactHistory = { key: 'northgatecommercial', bids: 2, won: 0, last_bid_on: '2026-05-01', on_deck: false }
const cold: ContactHistory = { key: 'calderfinch', bids: 3, won: 0, last_bid_on: '2026-04-01', on_deck: false }
function ctx(over: Partial<SkimContext> = {}): SkimContext {
  return { todayYmd: '2026-11-10', office, history: new Map([won, seen, cold].map((h) => [h.key, h])), ...over }
}
function read(over: Partial<ResearchPermitRow> = {}, c: SkimContext = ctx(), sheet?: FitSheet) {
  return permitBand(skimScore(row(over), c), c, sheet)
}

describe('the three bands (punch list #464, step 1)', () => {
  it("names the bands in the owner's words, best first", () => {
    expect(BANDS.map((b) => BAND_WORDS[b])).toEqual(['We want it', 'Acceptable', 'Likely not a fit'])
  })

  it('puts a permit every line wants in We want it, and says what fits', () => {
    const b = read()
    expect(b.band).toBe('want')
    expect(b.lowest).toEqual([])
    expect(b.fits[0]).toBe('A new building.')
    expect(b.fits).toContain('$2.1M declared.')
    expect(b.fits.some((f) => /^\d+ miles out\.$/.test(f))).toBe(true)
    expect(b.fits).toContain('A builder we won with.')
    expect(b.fits).toContain('Applied, not yet issued.')
    expect(b.fits[b.fits.length - 1]).toBe('No plumber yet.')
    expect(bandLineWords(b.missing)).toBe('None.')
    expect(bandLineWords(b.watch)).toBe('None.')
  })

  it('lands a permit in the lowest band any one line puts it in, and names the line', () => {
    const remodel = read({ work_type: 'Commercial remodel' })
    expect(remodel.band).toBe('acceptable')
    expect(remodel.lowest).toEqual(['kind'])
    expect(remodel.missing).toEqual(['A remodel, not a new building.'])

    const siteWork = read({ work_type: 'Commercial site work' })
    expect(siteWork.band).toBe('not_fit')
    expect(siteWork.lowest).toEqual(['kind'])
    expect(siteWork.missing).toEqual(['Site work alone.'])
    // What still fits is still said.
    expect(siteWork.fits).toContain('A builder we won with.')

    const both = read({ work_type: 'Commercial addition', stage: 'issued', issued_on: '2026-11-06' })
    expect(both.band).toBe('acceptable')
    expect(both.lowest).toEqual(['kind', 'timing'])
    expect(both.missing).toEqual(['An addition, not a new building.', 'Already issued.'])
  })

  it('reads the size from the declared value or the area', () => {
    expect(read({ declared_value: 95_000, area_sf: 6200 }).band).toBe('want')
    expect(read({ declared_value: 95_000, area_sf: 6200 }).fits).toContain('6,200 sq ft.')
    const mid = read({ declared_value: 95_000, area_sf: null })
    expect(mid.band).toBe('acceptable')
    expect(mid.missing).toEqual(['Under $250k.', 'No area on the permit.'])
    expect(read({ declared_value: 95_000, area_sf: 3100 }).missing).toEqual(['Under $250k.'])
    const small = read({ declared_value: 9500, area_sf: 900 })
    expect(small.band).toBe('not_fit')
    expect(small.missing).toEqual(['Under $25k.'])
  })

  it('lets a line that cannot tell put the permit nowhere, and says what is missing', () => {
    const noValue = read({ declared_value: null, area_sf: null })
    expect(noValue.band).toBe('want')
    expect(noValue.missing).toEqual(['No value declared.'])
    const noPoint = read({ lat: null, lng: null })
    expect(noPoint.band).toBe('want')
    expect(noPoint.missing).toEqual(['No point on the map.'])
    const nobody = read({ contact: null })
    expect(nobody.band).toBe('want')
    expect(nobody.missing).toEqual(['Nobody is named on the permit.'])
    // A kind of work the sheet does not name says nothing.
    expect(read({ work_type: 'Commercial project' }).band).toBe('want')
  })

  it('reads the miles against both ends, and leaves them out where the score does', () => {
    const near = read()
    expect(near.band).toBe('want')
    const mid = read({ lat: 29.75, lng: -98.9 })
    expect(mid.band).toBe('acceptable')
    expect(mid.lowest).toEqual(['distance'])
    expect(mid.missing[0]).toMatch(/^\d+ miles out\.$/)
    const far = read({ lat: 30.4, lng: -97.7 })
    expect(far.band).toBe('not_fit')
    // A city the whole of which is a long drive keeps its miles off the band.
    const off = read({ lat: 30.4, lng: -97.7 }, ctx({ scoreMiles: false }))
    expect(off.band).toBe('want')
    expect(off.missing).toEqual([])
  })

  it('reads the builder: won or Good, new or bid, Avoid or bids with none won', () => {
    const fresh = read({ contact: 'Sable Creek Construction' })
    expect(fresh.band).toBe('acceptable')
    expect(fresh.lowest).toEqual(['builder'])
    expect(fresh.missing).toEqual(['New to us. No bid on file.'])
    expect(read({ contact: 'Northgate Commercial' }).missing).toEqual(['Bid, not yet won.'])

    const good = read({ contact: 'Sable Creek Construction' }, ctx({ marks: new Map([['p1', 'good']]) }))
    expect(good.band).toBe('want')
    expect(good.fits).toContain('A builder marked Good.')
    // Our own Good outranks bids with none won. Our own Avoid outranks a win.
    expect(read({ contact: 'Calder & Finch' }, ctx({ marks: new Map([['p1', 'good']]) })).band).toBe('want')
    const avoid = read({}, ctx({ marks: new Map([['p1', 'avoid']]) }))
    expect(avoid.band).toBe('not_fit')
    expect(avoid.watch).toEqual(['A builder marked Avoid.'])
    expect(avoid.missing).toEqual([])

    const coldOne = read({ contact: 'Calder & Finch' })
    expect(coldOne.band).toBe('not_fit')
    expect(coldOne.watch).toEqual(['3 bids priced and none won.'])
  })

  it("counts bids with none won from the same number the card's hint does", () => {
    const history = ctx().history
    expect(hintFor('Calder & Finch', history).tone).toBe('cold')
    expect(hintFor('Northgate Commercial', history).tone).toBe('seen')
    expect(TODAYS_SHEET.coldBids).toBe(3)
    // A sheet that waits for a fourth bid leaves three in Acceptable.
    expect(read({ contact: 'Calder & Finch' }, ctx(), { ...TODAYS_SHEET, coldBids: 4 }).band).toBe('acceptable')
  })

  it('reads the timing: applied, issued, or older than the sheet allows', () => {
    expect(read({ stage: 'issued', issued_on: '2026-11-06' }).missing).toEqual(['Already issued.'])
    const old = read({ filed_on: '2026-09-01' })
    expect(old.band).toBe('not_fit')
    expect(old.lowest).toEqual(['timing'])
    expect(old.missing).toEqual(['Filed 70 days ago.'])
    expect(read({ filed_on: null }).band).toBe('want')
    expect(read({ filed_on: null, stage: 'issued' }).missing).toEqual([])
  })

  it('never fits a name that only files permits for others, and says so as a flag', () => {
    const c = ctx({ filesForOthers: new Set(['p1']) })
    const b = read({}, c)
    expect(b.band).toBe('not_fit')
    expect(b.lowest).toEqual(['never'])
    expect(b.watch).toEqual(['The name only files permits for others.'])
    // The name is not the builder, so the builder line says nothing about it.
    expect(b.fits).not.toContain('A builder we won with.')
    expect(sheetReadings(skimScore(row(), c), c).find((r) => r.line === 'builder')?.band).toBeNull()
  })

  it('reads a changed sheet, the way step 2 will hand it one', () => {
    const tight: FitSheet = { ...TODAYS_SHEET, wantUsd: 5_000_000, wantSqFt: 50_000, wantMiles: 5 }
    const b = read({}, ctx(), tight)
    expect(b.band).toBe('acceptable')
    expect(b.lowest).toEqual(['size', 'distance'])
    expect(b.missing[0]).toBe('Under $5M.')
  })

  it("leaves the deck's order alone, and counts three bands that add up to it", () => {
    const rows = [
      row({ id: 'a' }),
      row({ id: 'b', work_type: 'Commercial remodel', contact: 'Northgate Commercial', declared_value: 180_000, area_sf: 3100 }),
      row({ id: 'c', work_type: 'Commercial site work', declared_value: 60_000, area_sf: null }),
      row({ id: 'd', contact: 'Sable Creek Construction', declared_value: 640_000, area_sf: 7200 }),
    ]
    const c = ctx()
    const deck = skimDeck(rows, c, 25_000)
    expect(deck.map((card) => card.row.id)).toEqual(['a', 'd', 'b', 'c'])
    const counts = bandCounts(deck.map((card) => permitBand(card, c)))
    expect(counts).toEqual({ want: 1, acceptable: 2, not_fit: 1 })
    expect(counts.want + counts.acceptable + counts.not_fit).toBe(deck.length)
  })

  it('says a pressed band is empty in the words of a good empty state', () => {
    expect(bandEmptyWords('want', false)).toBe('Nothing waiting on a skim in We want it.')
    expect(bandEmptyWords('not_fit', true)).toBe('Nothing waiting on a second look in Likely not a fit.')
  })
})
