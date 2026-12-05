/**
 * Permits, the answers teach the sheet (punch list #464, step 5): the offers this browser left. A person
 * pressed *Leave it*, and the offer stays left here until its pattern grows. The rules of what is left
 * are `sheetOffers.ts`. No Supabase.
 */
import { parseLeftOffers, withLeftOffer, type LeftOffers, type SheetOffer } from './sheetOffers'

const KEY = 'permits.sheetOffersLeft'

/** Every offer left on this device. Empty in a browser that keeps nothing. */
export function readLeftOffers(): LeftOffers {
  try {
    return parseLeftOffers(window.localStorage.getItem(KEY))
  } catch {
    return {}
  }
}

/** One offer left, with its pattern at this count. Hands back what is now left. */
export function rememberLeftOffer(offer: Pick<SheetOffer, 'patternKey' | 'key' | 'value'>, count: number): LeftOffers {
  const left = withLeftOffer(readLeftOffers(), offer, count)
  try {
    window.localStorage.setItem(KEY, JSON.stringify(left))
  } catch {
    // A browser that keeps nothing asks again on the next open.
  }
  return left
}
