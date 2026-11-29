import { describe, expect, it } from 'vitest'
import { plainWordsFailures } from '../../plainWords'
import { BOOK_OFFER_WORDS, bookOffer, bookPriceFor, bookPriceWords } from './bookOffer'
import { pricePoints } from './priceOverTime'
import { bookPriceEach, type CodeTeach, type PurchaseLine } from './whatWeBuy'

// Every name, code and price here is made up.
const line = (over: Partial<PurchaseLine> & { id: string }): PurchaseLine => ({ invoiceId: `b-${over.id}`, billNumber: `S-${over.id}`, houseId: 'h1', datedOn: '2026-10-22', lineKind: 'part', houseCode: 'RS-11204', description: 'COP TUBE', unit: 'FT', pricingUnit: 'each', unitPrice: 3.84, partId: null, quantity: 80, extendedCents: 30720, ...over })
const TEACH: CodeTeach = { houseId: 'h1', codeKey: 'RS11204', partId: 'p-tube', notAPart: false }
const HOUSES = new Map([['h1', 'Ridgeway Supply'], ['h2', 'Pecan Supply Co']])
type Book = { houseId: string; price: number; checkedOn: string | null }
const BOOK: Book = { houseId: 'h1', price: 3.62, checkedOn: '2026-07-14' }

function offerFor(lines: PurchaseLine[], teaches: CodeTeach[] = [TEACH], book: Book | null = BOOK, partId: string | null = 'p-tube') {
  const points = pricePoints({ lines, teaches, rowKey: 'part:p-tube', houseNames: HOUSES })
  return bookOffer({ partId, book, points, lines, teaches })
}

describe('a bill’s price offered to the Parts Book (punch list #298 PR 2b)', () => {
  it('offers the last price paid at the book’s own house, from the newest bill', () => {
    const o = offerFor([line({ id: '2', datedOn: '2026-09-18', unitPrice: 3.78 }), line({ id: '1' }), line({ id: '3', houseId: 'h2', houseCode: 'PS-9', datedOn: '2026-10-30', unitPrice: 3.71, partId: 'p-tube' })])
    expect(o).toEqual({ lineId: '1', partId: 'p-tube', houseId: 'h1', houseName: 'Ridgeway Supply', price: 3.84, was: 3.62, datedOn: '2026-10-22', billNumber: 'S-1', send: { unitPrice: 3.84, pricingUnit: 'each', unitFactor: 1 } })
  })

  it('offers nothing when the book has no price, the row is no part, or the book’s house sold none', () => {
    expect(offerFor([line({ id: '1' })], [TEACH], null)).toBeNull()
    expect(offerFor([line({ id: '1' })], [TEACH], BOOK, null)).toBeNull()
    expect(offerFor([line({ id: '1' })], [TEACH], { ...BOOK, houseId: 'h2' })).toBeNull()
  })

  it('offers nothing once the book was checked on or after the bill’s day, and offers again for a book never checked', () => {
    expect(offerFor([line({ id: '1' })], [TEACH], { ...BOOK, checkedOn: '2026-10-22' })).toBeNull()
    expect(offerFor([line({ id: '1' })], [TEACH], { ...BOOK, checkedOn: '2026-11-01' })).toBeNull()
    expect(offerFor([line({ id: '1' })], [TEACH], { ...BOOK, checkedOn: '2026-10-21' })?.price).toBe(3.84)
    expect(offerFor([line({ id: '1' })], [TEACH], { ...BOOK, checkedOn: null })?.price).toBe(3.84)
  })

  it('a stick against a book priced a foot: the price is the card’s, and the house’s number keeps its factor', () => {
    const o = offerFor([line({ id: '1', unit: 'EA', unitPrice: 38.4, quantity: 8, extendedCents: 30720 })], [{ ...TEACH, unitFactor: 10 }])
    expect(o?.price).toBe(3.84)
    // The database divides the price sent by the factor sent, and writes that factor back on the house's number.
    expect(o?.send).toEqual({ unitPrice: 38.4, pricingUnit: 'each', unitFactor: 10 })
    expect(o!.send.unitPrice / o!.send.unitFactor).toBeCloseTo(o!.price, 6)
  })

  it('a bill priced by the hundred keeps its pricing unit on the line, and the price sent is for one', () => {
    const o = offerFor([line({ id: '1', pricingUnit: 'per_hundred', unitPrice: 384, quantity: 200, extendedCents: 76800 })])
    expect(o?.price).toBe(3.84)
    expect(o?.send).toEqual({ unitPrice: 3.84, pricingUnit: 'per_hundred', unitFactor: 1 })
  })

  it('a number filed by the hundred on a bill priced by the hundred is divided once (finding 534)', () => {
    const lines = [line({ id: '1', pricingUnit: 'per_hundred', unitPrice: 384, quantity: 200, extendedCents: 76800 })]
    const o = offerFor(lines, [{ ...TEACH, unitFactor: 100 }])
    // The factor is the whole divisor, the pricing unit included: 384 a hundred is 3.84 for one, never 0.04.
    expect(o?.price).toBe(3.84)
    expect(o?.send).toEqual({ unitPrice: 384, pricingUnit: 'per_hundred', unitFactor: 100 })
    expect(bookPriceFor(lines[0]!, 100)).toEqual({ unitPrice: 384, unitFactor: 100 })
    // The same number on a bill that prints the price for one hundred as each reads the same.
    expect(offerFor([line({ id: '1', pricingUnit: 'each', unitPrice: 384, quantity: 2, extendedCents: 76800 })], [{ ...TEACH, unitFactor: 100 }])?.price).toBe(3.84)
  })

  it('a factor other than 1 on a line that prints no price for one is not offered (finding 535)', () => {
    const noPrice = line({ id: '1', unitPrice: null, quantity: 8, extendedCents: 30720 })
    expect(bookPriceFor(noPrice, 10)).toBeNull()
    expect(offerFor([noPrice], [{ ...TEACH, unitFactor: 10 }])).toBeNull()
    // With a factor of 1 the same line is offered, from its total over its count.
    expect(bookPriceFor(noPrice, 1)).toEqual({ unitPrice: 38.4, unitFactor: 1 })
  })

  it('a line that prints no price for one is worked out from its total and its count', () => {
    const o = offerFor([line({ id: '1', unitPrice: null, quantity: 80, extendedCents: 30720 })])
    expect(o?.price).toBe(3.84)
    expect(o?.send.unitPrice).toBeCloseTo(3.84, 6)
  })

  it('the price offered is the one the card shows, to the cent, for every case above', () => {
    for (const [lines, teaches] of [
      [[line({ id: '1', unitPrice: 3.845 })], [TEACH]],
      [[line({ id: '1', unit: 'EA', unitPrice: 38.47, quantity: 8 })], [{ ...TEACH, unitFactor: 10 }]],
    ] as const) {
      const points = pricePoints({ lines: [...lines], teaches: [...teaches], rowKey: 'part:p-tube', houseNames: HOUSES })
      const o = bookOffer({ partId: 'p-tube', book: BOOK, points, lines: [...lines], teaches: [...teaches] })
      expect(o?.price).toBe(Math.round(points[0]!.priceEach * 100) / 100)
    }
  })

  it('what is sent, divided as the database divides it, is the Last paid card’s own price for every line the press offers', () => {
    const offered = [
      line({ id: '1' }),
      line({ id: '2', pricingUnit: 'per_hundred', unitPrice: 79.31, quantity: 300, extendedCents: 23793 }),
      line({ id: '3', pricingUnit: 'per_thousand', unitPrice: 412.5, quantity: 2000, extendedCents: 82500 }),
      line({ id: '4', unit: 'EA', unitPrice: 37.1, quantity: 12, extendedCents: 44520 }),
      line({ id: '5', unitPrice: null, quantity: 7, extendedCents: 2599 }),
    ]
    for (const l of offered) {
      for (const factor of [1, 10, 100, 12, 3]) {
        const sent = bookPriceFor(l, factor)
        if (factor !== 1 && l.unitPrice == null) {
          // The one place the press parts from the card (finding 535): the card divides, the press offers nothing.
          expect(sent).toBeNull()
          expect(bookPriceEach(l, factor)).not.toBeNull()
          continue
        }
        expect(sent!.unitFactor).toBe(factor)
        expect(sent!.unitPrice / sent!.unitFactor).toBeCloseTo(bookPriceEach(l, factor)!, 9)
        // A factor other than 1 sends the price the bill prints, to the digit.
        if (factor !== 1) expect(sent!.unitPrice).toBe(l.unitPrice)
      }
    }
  })

  it('a price under a cent is not offered', () => {
    expect(offerFor([line({ id: '1', unitPrice: 0.004 })])).toBeNull()
  })
})

describe('the offer’s words', () => {
  const o = { price: 3.84, was: 3.62, houseName: 'Ridgeway Supply', billNumber: 'S-118342' }

  it('the press names the price, and its hover says the house, the bill and its day', () => {
    expect(BOOK_OFFER_WORDS.press(o)).toBe('Use $3.84')
    expect(BOOK_OFFER_WORDS.pressTitle(o, 'Oct 22')).toBe('Set the book’s price at Ridgeway Supply to $3.84, from bill S-118342 of Oct 22')
  })

  it('a price under a dollar reads as the book keeps it, in cents', () => {
    expect(bookPriceWords(0.38)).toBe('$0.38')
    expect(BOOK_OFFER_WORDS.press({ price: 0.38 })).toBe('Use $0.38')
    expect(bookPriceWords(1234.5)).toBe('$1,234.50')
  })

  it('after the press the toast says what the book has and where it came from, and a bill with no number is a bill', () => {
    expect(BOOK_OFFER_WORDS.done(o)).toBe('The book now has $3.84 at Ridgeway Supply, from bill S-118342.')
    expect(BOOK_OFFER_WORDS.done({ ...o, billNumber: ' ' })).toBe('The book now has $3.84 at Ridgeway Supply, from a bill.')
  })

  it('a big move asks first, and its button names the act', () => {
    const q = BOOK_OFFER_WORDS.bigMove({ ...o, price: 38.4 })
    expect(q.title).toBe('A big move in price')
    expect(q.message).toBe('The book has $3.62 at Ridgeway Supply. The bill says $38.40. A move this big is often a unit, like a stick against a foot. Check the bill before you use it.')
    expect(q.confirmLabel).toBe('Use $38.40')
    expect(q.cancelLabel).toBe('Leave the book')
  })

  it('every line a person reads is plain words', () => {
    const q = BOOK_OFFER_WORDS.bigMove({ ...o, price: 38.4 })
    for (const words of [BOOK_OFFER_WORDS.done(o), BOOK_OFFER_WORDS.undone, BOOK_OFFER_WORDS.undoLeft, BOOK_OFFER_WORDS.newer(o), q.message]) expect(plainWordsFailures(words)).toEqual([])
  })
})
