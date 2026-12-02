import { describe, expect, it } from 'vitest'
import {
  BUNDLE_SAVE_LABEL,
  BUNDLE_USE_UNSET,
  bundleKeepPicked,
  bundlePriceInUse,
  bundleSaveLabel,
  bundleUseAfterRemove,
  bundleUseLine,
  type BundlePriceDraft,
  type BundleUseChoice,
} from './bundleUseChoice'

// Invented supply houses and prices.
const north: BundlePriceDraft = { supplyHouseId: 'h-north', supplyHouseName: 'North Yard Supply', price: 2544.6 }
const cedar: BundlePriceDraft = { supplyHouseId: 'h-cedar', supplyHouseName: 'Cedar Pipe Co', price: 2410 }

const pick = (p: BundlePriceDraft): BundleUseChoice => ({ kind: 'price', supplyHouseId: p.supplyHouseId })
const keep: BundleUseChoice = { kind: 'keep' }

describe('bundlePriceInUse', () => {
  it('uses nothing when the assembly has no bundle price', () => {
    expect(bundlePriceInUse([], BUNDLE_USE_UNSET)).toBeNull()
  })

  it('starts on the price when the assembly has exactly one', () => {
    expect(bundlePriceInUse([north], BUNDLE_USE_UNSET)).toBe(north)
  })

  it('leaves two or more to the person, the lower one included', () => {
    expect(bundlePriceInUse([north, cedar], BUNDLE_USE_UNSET)).toBeNull()
  })

  it('drops the starting pick when a second price is added', () => {
    expect(bundlePriceInUse([north], BUNDLE_USE_UNSET)).toBe(north)
    expect(bundlePriceInUse([north, cedar], BUNDLE_USE_UNSET)).toBeNull()
  })

  it('holds her own pick when more prices are added', () => {
    expect(bundlePriceInUse([north, cedar], pick(north))).toBe(north)
    expect(bundlePriceInUse([north, cedar], pick(cedar))).toBe(cedar)
  })

  it('uses nothing once she picks Keep the part lines, with one price or several', () => {
    expect(bundlePriceInUse([north], keep)).toBeNull()
    expect(bundlePriceInUse([north, cedar], keep)).toBeNull()
  })

  it('reads a pick whose price is gone as no press', () => {
    expect(bundlePriceInUse([cedar], pick(north))).toBe(cedar)
    expect(bundlePriceInUse([], pick(north))).toBeNull()
  })
})

describe('bundleKeepPicked', () => {
  it('is picked by her press alone, never by the rule', () => {
    expect(bundleKeepPicked(keep)).toBe(true)
    expect(bundleKeepPicked(BUNDLE_USE_UNSET)).toBe(false)
    expect(bundleKeepPicked(pick(north))).toBe(false)
  })
})

describe('bundleUseAfterRemove', () => {
  it('goes back to no press when the picked price is removed', () => {
    expect(bundleUseAfterRemove(pick(north), north.supplyHouseId)).toEqual(BUNDLE_USE_UNSET)
  })

  it('leaves a pick on another price, Keep and no press as they are', () => {
    expect(bundleUseAfterRemove(pick(cedar), north.supplyHouseId)).toEqual(pick(cedar))
    expect(bundleUseAfterRemove(keep, north.supplyHouseId)).toEqual(keep)
    expect(bundleUseAfterRemove(BUNDLE_USE_UNSET, north.supplyHouseId)).toEqual(BUNDLE_USE_UNSET)
  })

  it('lets the price that is left take the fixture after the picked one goes', () => {
    const after = bundleUseAfterRemove(pick(north), north.supplyHouseId)
    expect(bundlePriceInUse([cedar], after)).toBe(cedar)
  })
})

describe('bundleSaveLabel', () => {
  it('names the price the save will use', () => {
    expect(bundleSaveLabel(north)).toBe('Save and use $2,544.60')
  })

  it('is the plain save when the part lines stay', () => {
    expect(bundleSaveLabel(null)).toBe(BUNDLE_SAVE_LABEL)
  })
})

describe('bundleUseLine', () => {
  it('says nothing with no price on the list', () => {
    expect(bundleUseLine([], BUNDLE_USE_UNSET)).toBeNull()
  })

  it('says the bundle line replaces the part lines when a price is in use', () => {
    expect(bundleUseLine([north], BUNDLE_USE_UNSET)).toBe(
      'Saving puts one bundle line at $2,544.60 on this fixture, in place of its part lines.',
    )
  })

  it('says the part lines stay after Keep the part lines', () => {
    expect(bundleUseLine([north], keep)).toBe('Saving keeps this fixture’s part lines. The prices are saved with the assembly.')
  })

  it('asks for a pick when two prices stand and none is picked', () => {
    expect(bundleUseLine([north, cedar], BUNDLE_USE_UNSET)).toBe(
      'No price is picked, so saving keeps this fixture’s part lines. Pick the price to use.',
    )
  })
})
