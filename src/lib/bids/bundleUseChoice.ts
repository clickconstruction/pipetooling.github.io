import { moneyWords } from '../moneyParts'

/**
 * Which bundle price a fixture takes when an assembly is saved from it (Takeoffs → Save as Assembly → Add Assembly,
 * the radio **Use for takeoff**).
 *
 * The pick is never stored. It is an act at the save: with a price in use the fixture's part lines are replaced by
 * one bundle line at that price, and with none the fixture keeps its part lines.
 *
 * An estimator asked for the radio to start picked (2026-12-02). The decisions that day:
 * - a price starts picked only when the assembly has exactly one;
 * - with two or more nothing is picked until she picks, as before;
 * - a last choice, **Keep the part lines**, is the way to say no, since a radio cannot be unpicked;
 * - the save button names what the save will do.
 */

/** One draft bundle price in the Add Assembly window: one quote per supply house. */
export type BundlePriceDraft = { supplyHouseId: string; supplyHouseName: string; price: number }

/**
 * What the person chose with the radios. `unset` is no press yet, so the rule decides. `price` and `keep` are her
 * own presses, and they hold whatever is added afterwards.
 */
export type BundleUseChoice = { kind: 'unset' } | { kind: 'price'; supplyHouseId: string } | { kind: 'keep' }

/** The choice a window opens with, and the one every close puts back. */
export const BUNDLE_USE_UNSET: BundleUseChoice = { kind: 'unset' }

/** The words of the last radio. */
export const BUNDLE_KEEP_PART_LINES_LABEL = 'Keep the part lines'

/** The words of the save button when no price is in use. */
export const BUNDLE_SAVE_LABEL = 'Save assembly'

/**
 * The price the save will put on the fixture, or null when the part lines stay.
 *
 * Her own pick wins while its price is still on the list. With no press yet, a lone price is in use and two or more
 * leave it to her. A pick whose price was removed reads as no press.
 */
export function bundlePriceInUse(prices: readonly BundlePriceDraft[], choice: BundleUseChoice): BundlePriceDraft | null {
  if (choice.kind === 'keep') return null
  if (choice.kind === 'price') {
    const picked = prices.find((p) => p.supplyHouseId === choice.supplyHouseId)
    if (picked) return picked
  }
  return prices.length === 1 ? (prices[0] ?? null) : null
}

/** Whether the radio **Keep the part lines** is the picked one. Only her own press picks it. */
export function bundleKeepPicked(choice: BundleUseChoice): boolean {
  return choice.kind === 'keep'
}

/** The choice after a price is removed: a pick on that price goes back to no press, anything else stands. */
export function bundleUseAfterRemove(choice: BundleUseChoice, removedSupplyHouseId: string): BundleUseChoice {
  if (choice.kind === 'price' && choice.supplyHouseId === removedSupplyHouseId) return BUNDLE_USE_UNSET
  return choice
}

/** The save button's words: the act and the price it will use, or the plain save. */
export function bundleSaveLabel(inUse: BundlePriceDraft | null): string {
  return inUse ? `Save and use ${moneyWords(inUse.price)}` : BUNDLE_SAVE_LABEL
}

/**
 * The line under the radios, which says what the save will do to the fixture. Null with no price on the list, where
 * there is nothing to say.
 */
export function bundleUseLine(prices: readonly BundlePriceDraft[], choice: BundleUseChoice): string | null {
  if (prices.length === 0) return null
  const inUse = bundlePriceInUse(prices, choice)
  if (inUse) return `Saving puts one bundle line at ${moneyWords(inUse.price)} on this fixture, in place of its part lines.`
  if (choice.kind === 'keep') return 'Saving keeps this fixture’s part lines. The prices are saved with the assembly.'
  return 'No price is picked, so saving keeps this fixture’s part lines. Pick the price to use.'
}
