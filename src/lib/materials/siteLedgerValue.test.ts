import { describe, expect, it } from 'vitest'
import { latestMultiplier, ledgerValue, ledgerValueNote, ledgerValueReading, multiplierCheck, multiplierText, whyCheck, type SiteMultiplier } from './siteLedgerValue'

const row = (id: string, multiplier: number, at: string, why = 'One third product, one third transport, one third margin.'): SiteMultiplier => ({ id, multiplier, why, byName: 'Dana', at })

describe('latestMultiplier', () => {
  it('reads the newest answer', () => {
    expect(latestMultiplier([row('a', 3, '2026-11-30T10:00:00Z'), row('b', 5, '2026-11-30T12:00:00Z')])?.multiplier).toBe(5)
  })
  it('lets the one before stand again once the newest is gone', () => {
    expect(latestMultiplier([row('a', 3, '2026-11-30T10:00:00Z')])?.multiplier).toBe(3)
  })
  it('is null when nobody has set one', () => {
    expect(latestMultiplier([])).toBeNull()
  })
  it('breaks a tie on the instant by id, so two readers agree', () => {
    expect(latestMultiplier([row('b', 5, '2026-11-30T10:00:00Z'), row('a', 3, '2026-11-30T10:00:00Z')])?.id).toBe('b')
  })
})

describe('ledgerValue', () => {
  it('is Worth times the multiplier, to the cent', () => {
    expect(ledgerValue(98551.01, 3)).toBe(295653.03)
    expect(ledgerValue(98551.01, 5)).toBe(492755.05)
    expect(ledgerValue(10.1, 1.25)).toBe(12.63)
  })
  it('is null with no multiplier or no Worth, never a guess', () => {
    expect(ledgerValue(100, null)).toBeNull()
    expect(ledgerValue(null, 3)).toBeNull()
    expect(ledgerValue(Number.NaN, 3)).toBeNull()
  })
  it('keeps a Worth of nothing as nothing', () => {
    expect(ledgerValue(0, 5)).toBe(0)
  })
})

describe('multiplierText', () => {
  it('prints a whole number bare and keeps a fraction', () => {
    expect(multiplierText(3)).toBe('3')
    expect(multiplierText(2.5)).toBe('2.5')
    expect(multiplierText(1.25)).toBe('1.25')
  })
})

describe('multiplierCheck', () => {
  it('keeps a number in range', () => {
    expect(multiplierCheck('3')).toBeNull()
    expect(multiplierCheck(' 2.5 ')).toBeNull()
    expect(multiplierCheck('20')).toBeNull()
  })
  it('refuses nothing, words, zero, a negative and too much', () => {
    expect(multiplierCheck('')).toBe('Type a number.')
    expect(multiplierCheck('three')).toMatch(/Type a number/)
    expect(multiplierCheck('0')).toMatch(/above 0/)
    expect(multiplierCheck('-2')).toMatch(/above 0/)
    expect(multiplierCheck('21')).toMatch(/at most 20/)
  })
  it('refuses a third place after the point, which the table would round', () => {
    expect(multiplierCheck('3.333')).toMatch(/two places/)
  })
})

describe('whyCheck', () => {
  it('asks for a reason', () => {
    expect(whyCheck('   ')).toBe('Say why in a few words.')
    expect(whyCheck('Product, transport and margin.')).toBeNull()
  })
  it('holds the reason to the table’s length', () => {
    expect(whyCheck('x'.repeat(301))).toMatch(/under 300/)
  })
})

describe('ledgerValueNote', () => {
  it('names the next press when no multiplier is set', () => {
    expect(ledgerValueNote({ hasMultiplier: false, pricedLines: 4, canSet: true, why: '' })).toBe('Worth times a multiplier you set for this site.')
    expect(ledgerValueNote({ hasMultiplier: false, pricedLines: 4, canSet: false, why: '' })).toBe('A dev or a controller sets the multiplier for this site.')
  })
  it('says Worth comes first on a site with no price', () => {
    expect(ledgerValueNote({ hasMultiplier: true, pricedLines: 0, canSet: true, why: 'Because.' })).toMatch(/no Worth to multiply/)
  })
  it('while a read is out it names the read, never a missing price or a missing multiplier (finding 800)', () => {
    expect(ledgerValueNote({ hasMultiplier: true, pricedLines: 0, canSet: true, why: 'Because.', reading: 'boxes' })).toBe('The boxes are still being read.')
    expect(ledgerValueNote({ hasMultiplier: false, pricedLines: 4, canSet: true, why: '', reading: 'multiplier' })).toBe('The multiplier is still being read.')
    expect(ledgerValueNote({ hasMultiplier: true, pricedLines: 0, canSet: true, why: 'Because.', reading: null })).toMatch(/no Worth to multiply/)
  })
  it('is the reason as written otherwise', () => {
    expect(ledgerValueNote({ hasMultiplier: true, pricedLines: 4, canSet: true, why: 'Product, transport and margin.' })).toBe('Product, transport and margin.')
  })
})

describe('ledgerValueReading', () => {
  it('waits on the boxes first, then on the multiplier, then on nothing', () => {
    expect(ledgerValueReading({ boxesReading: true, multiplierRead: false })).toBe('boxes')
    expect(ledgerValueReading({ boxesReading: true, multiplierRead: true })).toBe('boxes')
    expect(ledgerValueReading({ boxesReading: false, multiplierRead: false })).toBe('multiplier')
    expect(ledgerValueReading({ boxesReading: false, multiplierRead: true })).toBeNull()
  })
})
