import { describe, expect, it } from 'vitest'
import type { PricePick } from './bookPrice'
import { containerLines, type Container, type Movement } from './onSite'
import { ledgerValue } from './siteLedgerValue'
import { sitePartRows, type SiteRollupJob } from './siteRollup'
import { siteWorth } from './siteWorth'
import { buildOurPricePaper, OUR_PRICE_HEADS, OUR_PRICE_TITLE, OUR_PRICE_TOTAL_WORDS, ourPriceBlockedWords, ourPriceCountWords, ourPriceHeldWords, shareCents } from './ourPricePaper'

// Every name, count and price here is made up.
const NOW = new Date('2026-12-02T18:00:00Z')
const pick = (price: number, from: PricePick['from'] = 'site'): PricePick => ({ price, from, supplyHouse: null, checkedOn: null, ageDays: null, stale: false })

function job(names: Array<[string, number, string?]>): SiteRollupJob {
  const containers: Container[] = names.map((_, i) => ({ id: `b${i}`, jobId: 'ja', label: `R${i + 1}`, kind: 'cage', where: '', locationId: null, lat: null, lng: null, retiredAt: null, createdAt: '2026-10-01T00:00:00Z' }))
  const movements: Movement[] = names.map(([name, quantity, partId], i) => ({ id: `m${i}`, jobId: 'ja', partId: partId ?? null, partName: name, manufacturer: null, quantity, reason: 'delivered', fromContainerId: null, toContainerId: `b${i}`, unitPrice: null, note: null, byUserId: 'u1', byName: 'Dana', at: '2026-10-02T00:00:00Z' }) as Movement)
  return { jobId: 'ja', label: 'J1042', containers, places: [], lines: containerLines(movements) }
}
const rows = sitePartRows([job([['Copper tee', 300, 'book-1'], ['Wax ring', 7], ['Hanger strap', 3], ['Old valve', 5], ['Scrap bin', 1]])], NOW)
const prices = (key: string): PricePick | null => (key === 'id:book-1' ? pick(2.18, 'book') : key === 'text:wax ring' ? pick(0.335) : key === 'text:hanger strap' ? pick(1.115) : null)

describe('buildOurPricePaper', () => {
  it('lists each priced part with its count and our price, by name, and nothing else about it', () => {
    const paper = buildOurPricePaper(rows, prices, 3)!
    expect(paper.lines.map((l) => l.name)).toEqual(['Copper tee', 'Hanger strap', 'Wax ring'])
    expect(paper.lines[0]).toEqual({ key: paper.lines[0]!.key, name: 'Copper tee', pieces: 300, ourPrice: 1962 })
    // A line carries a name, a count and one amount: no price of one, no source, no multiplier.
    for (const l of paper.lines) expect(Object.keys(l).sort()).toEqual(['key', 'name', 'ourPrice', 'pieces'])
    expect(paper.pieces).toBe(310)
  })

  it('adds up to the Ledger value the tile reads, to the cent, for any multiplier', () => {
    for (const m of [0.01, 0.37, 1, 1.33, 2.5, 3, 7.77, 20]) {
      const paper = buildOurPricePaper(rows, prices, m)!
      const cents = paper.lines.reduce((n, l) => n + Math.round(l.ourPrice * 100), 0)
      const tile = ledgerValue(siteWorth(rows, prices).known, m)!
      expect(paper.total).toBe(tile)
      expect(cents).toBe(Math.round(tile * 100))
    }
  })

  it('holds back what has no price and what was set aside, and counts each for the office', () => {
    const paper = buildOurPricePaper(rows, prices, 3, (r) => r.name === 'Scrap bin')!
    expect(paper.held).toEqual({ noPriceRows: 1, noPricePieces: 5, leftOutRows: 1 })
    expect(paper.lines.some((l) => l.name === 'Old valve' || l.name === 'Scrap bin')).toBe(false)
    expect(ourPriceHeldWords(paper.held)).toEqual(['1 part has no price yet, so it is not on this paper.', '5 pieces have no price in all, and are left out of the counts.', '1 row was set aside as not a part.'])
    expect(ourPriceHeldWords({ noPriceRows: 0, noPricePieces: 0, leftOutRows: 0 })).toEqual([])
  })

  it('is not drawn with no multiplier or with nothing priced: a paper is never made of a guess', () => {
    expect(buildOurPricePaper(rows, prices, null)).toBeNull()
    expect(buildOurPricePaper(rows, prices, 0)).toBeNull()
    expect(buildOurPricePaper(rows, () => null, 3)).toBeNull()
    expect(ourPriceBlockedWords({ hasMultiplier: false, pricedLines: 4 })).toMatch(/Set the multiplier/)
    expect(ourPriceBlockedWords({ hasMultiplier: true, pricedLines: 0 })).toMatch(/has a price yet/)
    expect(ourPriceBlockedWords({ hasMultiplier: true, pricedLines: 4 })).toBeNull()
  })
})

describe('shareCents', () => {
  it('gives the cents left over to the largest parts of a cent, the earlier line first on a tie', () => {
    expect(shareCents([33.4, 33.3, 33.3], 100)).toEqual([34, 33, 33])
    expect(shareCents([0.5, 0.5], 1)).toEqual([1, 0])
    expect(shareCents([10, 20], 30)).toEqual([10, 20])
  })
  it('takes cents back when the total sits under the floors, and never goes under zero', () => {
    expect(shareCents([10.9, 0.1], 10)).toEqual([10, 0])
    expect(shareCents([], 0)).toEqual([])
  })
})

describe('the paper’s words', () => {
  it('name our price, and never cost, Worth, a markup, a multiplier or the price of one', () => {
    const paper = buildOurPricePaper(rows, prices, 3)!
    const printed = [OUR_PRICE_TITLE, ...Object.values(OUR_PRICE_HEADS), OUR_PRICE_TOTAL_WORDS, ourPriceCountWords(paper)].join(' ')
    expect(printed).toMatch(/our price/i)
    expect(printed).not.toMatch(/cost|worth|mark-?up|multipl|price of one|ledger|value/i)
    expect(ourPriceCountWords(paper)).toBe('3 parts · 310 pieces')
  })
})
