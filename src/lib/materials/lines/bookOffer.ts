/**
 * A bill's price offered to the Parts Book (punch list #298 PR 2b; the press **Use $3.84** on frame H of the card's
 * mock-up). Pure.
 *
 * The book keeps one price per part per house. Price over time draws that price beside what the bills say was
 * paid, and until now the only way to move the book was to open the part and type. The owner's call, 2026-11-29:
 * a bill's price reaches the book "by a press", never by itself, because the book feeds bid pricing.
 *
 * The offer is the last price paid at the house the book's card names, when that bill is newer than the day the
 * book's price was checked. The press writes through `price_row_file`, the function the price sheets file with. It
 * refuses an older paper over a newer price and holds a move past a quarter until a person says they looked, and
 * `price_row_take_back` undoes it.
 */
import { foldCode } from '../partMatch'
import type { PricingUnit } from './paperChecks'
import type { PricePoint } from './priceOverTime'
import { indexTeaches, priceEach, priceWords, type CodeTeach, type PurchaseLine } from './whatWeBuy'

export interface BookOffer {
  lineId: string
  partId: string
  houseId: string
  houseName: string
  /** The price offered for one of the book's units, to the cent, as the database will keep it. */
  price: number
  /** The book's price it would replace. */
  was: number
  datedOn: string
  billNumber: string
  /**
   * What `price_row_file` is sent. The database divides the price by the factor, and writes the factor back on the
   * house's number. So the factor sent is always the crosswalk's own, and the house's number keeps what it was taught.
   * The pricing unit is the line's own: the function writes it back on the line, and another would change how the
   * bill reads.
   */
  send: { unitPrice: number; pricingUnit: PricingUnit; unitFactor: number }
}

const cents = (dollars: number): number => Math.round(dollars * 100) / 100

/**
 * The offer for one part, or null when there is none to make: the book has no price to move, no bill at the book's
 * house prints a price, the book was checked on or after that bill's day, or the price comes to under a cent.
 * `points` are the part's purchases newest first, as `pricePoints` answers them.
 */
export function bookOffer(args: {
  partId: string | null | undefined
  book: { houseId: string; price: number; checkedOn: string | null } | null
  points: readonly PricePoint[]
  lines: readonly PurchaseLine[]
  teaches: readonly CodeTeach[]
}): BookOffer | null {
  const { partId, book } = args
  if (!partId || !book) return null
  const point = args.points.find((p) => p.houseId === book.houseId)
  if (!point) return null
  if (book.checkedOn && book.checkedOn >= point.datedOn) return null
  const line = args.lines.find((l) => l.id === point.lineId)
  if (!line) return null
  const taught = indexTeaches(args.teaches).get(`${line.houseId ?? ''}|${foldCode(line.houseCode)}`)?.unitFactor ?? 1
  const sent = bookPriceFor(line, taught > 0 ? taught : 1)
  if (!sent) return null
  const price = cents(sent.unitPrice / sent.unitFactor)
  if (price < 0.01) return null
  return { lineId: point.lineId, partId, houseId: book.houseId, houseName: point.houseName, price, was: book.price, datedOn: point.datedOn, billNumber: point.billNumber, send: { ...sent, pricingUnit: line.pricingUnit } }
}

/**
 * The price and the factor to send for one bill line, or null when the line cannot say (findings 533 to 535 of
 * 2026-11-29). A house's unit factor is the **whole** divisor of the house's printed price, the pricing unit
 * included: a price sheet's row priced by the hundred files with 100 and the house's number keeps it
 * (`supply_part_codes.unit_factor`, `price_row_file`, `rowCard.ts`). So:
 *
 *   - **a factor of 1** says nothing of units. The price is the line's own for one, through its pricing unit, and 1
 *     is sent, so the house's number stays as it is.
 *   - **any other factor** stands in for the line's pricing unit. The printed price is divided by it once. A line
 *     priced by the hundred on a number filed by the hundred is not divided twice.
 *   - **any other factor on a line that prints no price for one** is not offered. Its price is its total over its
 *     count, and one number cannot say whether the factor is a pricing unit or a pack (finding 535). A press that
 *     writes the book's price does not guess.
 */
export function bookPriceFor(line: Pick<PurchaseLine, 'unitPrice' | 'pricingUnit' | 'quantity' | 'extendedCents'>, unitFactor: number): { unitPrice: number; unitFactor: number } | null {
  if (unitFactor === 1) {
    const each = priceEach(line)
    return each == null ? null : { unitPrice: each, unitFactor: 1 }
  }
  return line.unitPrice != null && line.unitPrice > 0 ? { unitPrice: line.unitPrice, unitFactor } : null
}

/** A price as the book keeps it: dollars and cents. `priceWords` prints a third place under a dollar, which the book does not hold. */
export function bookPriceWords(dollars: number): string {
  return dollars < 1 ? `$${dollars.toFixed(2)}` : priceWords(dollars)
}

/** `bill S-118342`, or `a bill` when the paper prints no number. */
const billWords = (number: string): string => (number.trim() ? `bill ${number.trim()}` : 'a bill')

export const BOOK_OFFER_WORDS = {
  /** The press on the card **The book**. */
  press: (o: Pick<BookOffer, 'price'>): string => `Use ${bookPriceWords(o.price)}`,
  /** What the press does, on hover. `day` is the bill's day as the cards print it. */
  pressTitle: (o: Pick<BookOffer, 'price' | 'houseName' | 'billNumber'>, day: string): string => `Set the book’s price at ${o.houseName} to ${bookPriceWords(o.price)}, from ${billWords(o.billNumber)} of ${day}`,
  busy: 'Setting the price…',
  /** The toast after the press, with **Undo** beside it. */
  done: (o: Pick<BookOffer, 'price' | 'houseName' | 'billNumber'>): string => `The book now has ${bookPriceWords(o.price)} at ${o.houseName}, from ${billWords(o.billNumber)}.`,
  undo: 'Undo',
  undone: 'The book’s price is back to what it was.',
  /** Undo met a price someone changed since, or a row no longer filed: nothing is touched. */
  undoLeft: 'Someone changed that price since, so it was left as it is.',
  /** The database kept a newer price. */
  newer: (o: Pick<BookOffer, 'houseName'>): string => `The book’s price at ${o.houseName} is newer than this bill. It is kept.`,
  /** The question before a move past a quarter is written. */
  bigMove: (o: Pick<BookOffer, 'price' | 'was' | 'houseName' | 'billNumber'>): { title: string; message: string; confirmLabel: string; cancelLabel: string } => ({
    title: 'A big move in price',
    message: `The book has ${bookPriceWords(o.was)} at ${o.houseName}. The bill says ${bookPriceWords(o.price)}. A move this big is often a unit, like a stick against a foot. Check the bill before you use it.`,
    confirmLabel: `Use ${bookPriceWords(o.price)}`,
    cancelLabel: 'Leave the book',
  }),
} as const
