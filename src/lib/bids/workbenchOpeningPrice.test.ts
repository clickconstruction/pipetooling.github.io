import { describe, expect, it } from 'vitest'
import { plainSentence } from '../valuesInPlace'
import {
  appliedToast,
  backToast,
  openingAppliedLine,
  openingBackOffered,
  openingBackPlan,
  openingBackTitle,
  openingPriceKey,
  readOpeningPrice,
  writeOpeningPrice,
  type OpeningPrice,
} from './workbenchOpeningPrice'

function fakeStorage(seed: Record<string, string> = {}) {
  const map = new Map(Object.entries(seed))
  return {
    map,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  }
}

// Made-up figures: the price opened at $80,000, 60% on its costed rows.
const opening: OpeningPrice = { overrides: { a: 500, b: null, c: 120 }, revenue: 80000, costedPct: 60, at: 1790000000000, applied: true }

describe('workbenchOpeningPrice: kept on the device, per price', () => {
  it('writes and reads one price’s opening price, a row with no typed price included', () => {
    const s = fakeStorage()
    writeOpeningPrice(s, 'price-1', opening)
    expect(readOpeningPrice(s, 'price-1')).toEqual(opening)
    expect(readOpeningPrice(s, 'price-2')).toBeNull()
  })
  it('drops it with null', () => {
    const s = fakeStorage()
    writeOpeningPrice(s, 'price-1', opening)
    writeOpeningPrice(s, 'price-1', null)
    expect(s.map.has(openingPriceKey('price-1'))).toBe(false)
  })
  it('reads nothing from what it cannot trust, and drops a value that is no price', () => {
    expect(readOpeningPrice(fakeStorage({ [openingPriceKey('p')]: 'not json' }), 'p')).toBeNull()
    expect(readOpeningPrice(fakeStorage({ [openingPriceKey('p')]: JSON.stringify({ overrides: {}, revenue: 5 }) }), 'p')).toBeNull()
    expect(readOpeningPrice(fakeStorage({ [openingPriceKey('p')]: JSON.stringify({ overrides: { a: 1 } }) }), 'p')).toBeNull()
    const read = readOpeningPrice(fakeStorage({ [openingPriceKey('p')]: JSON.stringify({ overrides: { a: 1, b: 'x', c: null }, revenue: 5 }) }), 'p')
    expect(read).toEqual({ overrides: { a: 1, c: null }, revenue: 5, costedPct: null, at: 0, applied: false })
  })
  it('a browser that refuses storage loses nothing but the keeping', () => {
    const refuses = { getItem: () => { throw new Error('no') }, setItem: () => { throw new Error('no') }, removeItem: () => { throw new Error('no') } }
    expect(readOpeningPrice(refuses, 'p')).toBeNull()
    expect(() => writeOpeningPrice(refuses, 'p', opening)).not.toThrow()
  })
})

describe('workbenchOpeningPrice: what Back writes', () => {
  const row = (id: string, override: number | null, over: Partial<{ priced: boolean; held: boolean }> = {}) => ({ id, override, priced: override != null, held: false, ...over })
  it('writes every kept row whose typed price moved, back to what it was', () => {
    const plan = openingBackPlan(opening, [row('a', 640), row('b', 210), row('c', 120)])
    // c did not move. b had no typed price, so its typed price is cleared and it reads the book again.
    expect(plan.writes).toEqual([{ id: 'a', value: 500 }, { id: 'b', value: null }])
    expect(plan.addedSince).toBe(0)
  })
  it('never writes a held row, and skips a kept row the counts no longer have', () => {
    const plan = openingBackPlan(opening, [row('a', 640, { held: true }), row('c', 300)])
    expect(plan.writes).toEqual([{ id: 'c', value: 120 }])
  })
  it('counts the priced rows added since, which keep their prices', () => {
    const plan = openingBackPlan(opening, [row('a', 640), row('n1', 75), row('n2', null), row('n3', 40, { held: true }), row('n4', null, { priced: true })])
    expect(plan.writes).toEqual([{ id: 'a', value: 500 }])
    expect(plan.addedSince).toBe(2)
  })
  it('is offered only after an Apply, and only when going back would change something', () => {
    const moved = openingBackPlan(opening, [row('a', 640)])
    const same = openingBackPlan(opening, [row('a', 500), row('b', null), row('c', 120)])
    expect(openingBackOffered(opening, moved)).toBe(true)
    expect(openingBackOffered(opening, same)).toBe(false)
    expect(openingBackOffered({ ...opening, applied: false }, moved)).toBe(false)
    expect(openingBackOffered(null, moved)).toBe(false)
    expect(openingBackOffered(opening, null)).toBe(false)
  })
})

describe('workbenchOpeningPrice: its words', () => {
  it('the line after Apply names the price she opened at', () => {
    expect(openingAppliedLine(opening).map(plainSentence).join(' · ')).toBe('Applied. · You opened this price at $80,000.00 · 60% on costed rows')
    expect(openingAppliedLine({ ...opening, costedPct: null }).map(plainSentence)).toEqual(['Applied.', 'You opened this price at $80,000.00'])
  })
  it('the toasts count what was written and name the price', () => {
    expect(appliedToast(24, 70000)).toBe('24 prices applied. The price is now $70,000.')
    expect(appliedToast(1, 70000)).toBe('1 price applied. The price is now $70,000.')
    expect(backToast(24, opening, 0)).toBe('24 prices put back. The price is $80,000 again.')
    expect(backToast(24, opening, 2)).toBe('24 prices put back. The price is $80,000 again. 2 rows added since keep their prices.')
    expect(backToast(1, opening, 1)).toBe('1 price put back. The price is $80,000 again. 1 row added since keeps its price.')
  })
  it('the press says it writes, and that History can take it back', () => {
    const plan = openingBackPlan(opening, [{ id: 'a', override: 640, priced: true, held: false }])
    expect(openingBackTitle(opening, plan)).toBe('Writes 1 price back to where this price opened, $80,000.00. History keeps it as one line you can undo.')
  })
})
