import { describe, expect, it } from 'vitest'
import { bundleLineWords, bundlePriceAddedGoesOnLine, bundlePriceLineIsAt, type BundlePriceOnFile } from './bundleUseChoice'

// Edit Assembly opened from a bundle line (punch list #474, step 1). Invented supply houses, fixtures and prices.
const north: BundlePriceOnFile = { id: 'p-north', supplyHouseName: 'North Yard Supply', price: 2544.6 }
const cedar: BundlePriceOnFile = { id: 'p-cedar', supplyHouseName: 'Cedar Pipe Co', price: 2410 }

describe('bundlePriceLineIsAt', () => {
  it('is the house whose quote is the line’s figure', () => {
    expect(bundlePriceLineIsAt([cedar, north], 2544.6)).toBe(north)
  })

  it('matches to the cent, past a float’s last digits', () => {
    expect(bundlePriceLineIsAt([north], 2544.6000000001)).toBe(north)
    expect(bundlePriceLineIsAt([north], 2544.61)).toBeNull()
  })

  it('is none for a figure no house quotes, and with no prices', () => {
    expect(bundlePriceLineIsAt([cedar, north], 1999)).toBeNull()
    expect(bundlePriceLineIsAt([], 0)).toBeNull()
  })

  it('takes the first house when two quote the same figure', () => {
    const twin: BundlePriceOnFile = { id: 'p-twin', supplyHouseName: 'Twin Supply', price: 2410 }
    expect(bundlePriceLineIsAt([cedar, twin], 2410)).toBe(cedar)
  })
})

describe('bundlePriceAddedGoesOnLine', () => {
  it('puts a lone price on the line by itself', () => {
    expect(bundlePriceAddedGoesOnLine([north], 0)).toBe(north)
    expect(bundlePriceAddedGoesOnLine([north], 1800)).toBe(north)
  })

  it('moves nothing when the line is at that figure already', () => {
    expect(bundlePriceAddedGoesOnLine([north], 2544.6)).toBeNull()
  })

  it('moves nothing when the add makes a second price, or the list is empty', () => {
    expect(bundlePriceAddedGoesOnLine([cedar, north], 2544.6)).toBeNull()
    expect(bundlePriceAddedGoesOnLine([cedar, north], 0)).toBeNull()
    expect(bundlePriceAddedGoesOnLine([], 0)).toBeNull()
  })
})

describe('bundleLineWords', () => {
  const base = { fixture: 'EWC-1', movedPriceId: null }

  it('says nothing with no price on the list', () => {
    expect(bundleLineWords({ ...base, lineUnitPrice: 0, prices: [] })).toBeNull()
  })

  it('names the fixture, the figure and the house the line is at', () => {
    expect(bundleLineWords({ ...base, lineUnitPrice: 2544.6, prices: [cedar, north] })).toBe('EWC-1’s line is at $2,544.60, the price from North Yard Supply.')
  })

  it('says so when no house quotes the line’s figure', () => {
    expect(bundleLineWords({ ...base, lineUnitPrice: 1999, prices: [cedar, north] })).toBe('EWC-1’s line is at $1,999.00, which no supply house here quotes. Pick a price to use it.')
  })

  it('says that the add moved the line, while the line is still at that price', () => {
    expect(bundleLineWords({ fixture: 'EWC-1', lineUnitPrice: 2544.6, prices: [north], movedPriceId: 'p-north' })).toBe('This is the only price, so EWC-1’s line is now at $2,544.60.')
    // She picked another price since: the plain words are back.
    expect(bundleLineWords({ fixture: 'EWC-1', lineUnitPrice: 2410, prices: [cedar, north], movedPriceId: 'p-north' })).toBe('EWC-1’s line is at $2,410.00, the price from Cedar Pipe Co.')
  })

  it('reads without a fixture name', () => {
    expect(bundleLineWords({ fixture: ' ', lineUnitPrice: 2410, prices: [cedar], movedPriceId: null })).toBe('This fixture’s line is at $2,410.00, the price from Cedar Pipe Co.')
    expect(bundleLineWords({ fixture: '', lineUnitPrice: 2410, prices: [cedar], movedPriceId: 'p-cedar' })).toBe('This is the only price, so this fixture’s line is now at $2,410.00.')
  })
})
