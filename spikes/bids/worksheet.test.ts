import { describe, it, expect } from 'vitest'
import { seed } from './board'
import {
  sampleTarget,
  initialVersion,
  addLine,
  removeLine,
  needed,
  extended,
  updateRate,
} from './worksheet'

describe('local bid worksheets', () => {
  it('keeps the original separate and connects quantity to material needs and price', () => {
    const original = sampleTarget(seed().bids[0]!).sheets[0]!
    const s = structuredClone(original)
    s.counts[1]!.qty = 12
    expect(needed(s, s.parts[1]!)).toBe(24)
    expect(extended(s.counts[1]!.qty, s.books[0]!.rates[1]!)).toBe(4176)
    updateRate(s, 0, 1, { fixed: true })
    expect(extended(12, s.books[0]!.rates[1]!)).toBe(348)
    expect(original.counts[1]!.qty).toBe(6)
    expect(original.books[0]!.rates[1]!.fixed).toBe(false)
  })
  it('keeps rates and part references aligned when removing a fixture', () => {
    const s = sampleTarget(seed().bids[0]!).sheets[0]!
    removeLine(s, 'Counts', 0)
    expect(s.parts[0]!.countIndex).toBe(0)
    expect(s.books[0]!.rates[0]!.price).toBe(348)
    addLine(s, 'Counts')
    expect(s.books[0]!.rates).toHaveLength(s.counts.length)
    expect(extended(1, s.books[0]!.rates[s.counts.length - 1]!)).toBeNull()
  })
  it('opens a populated version for the requested tool and supports an empty price book', () => {
    const target = sampleTarget(seed().bids[0]!)
    target.sheets.unshift({ label: 'Base', counts: [], parts: [], books: [] })
    expect(initialVersion(target, 'Takeoffs')).toBe(1)
    const blank = target.sheets[0]!
    addLine(blank, 'Counts')
    updateRate(blank, 0, 0, { price: 0 })
    expect(blank.books[0]!.rates[0]!.price).toBe(0)
  })
})
