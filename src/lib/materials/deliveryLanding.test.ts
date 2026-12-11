import { describe, expect, it } from 'vitest'
import { landedWords, landingOf, shouldLand } from './deliveryLanding'

describe('what the database answered', () => {
  it('reads a landing, and why nothing landed', () => {
    expect(landingOf({ landed: 2, order: ' PO-7 ', why: null })).toEqual({ landed: 2, order: 'PO-7', why: null })
    expect(landingOf({ landed: 0, order: null, why: 'no_number' })).toEqual({ landed: 0, order: null, why: 'no_number' })
    expect(landingOf({ landed: 0, order: 'PO-7', why: 'already' })).toEqual({ landed: 0, order: 'PO-7', why: 'already' })
  })

  it('reads nothing from an answer that is not one', () => {
    for (const a of [null, undefined, 'x', [], {}, { landed: 0 }, { landed: 0, why: 'because' }, { landed: 'two' }]) expect(landingOf(a)).toBeNull()
  })

  it('a landing is never also a reason', () => {
    expect(landingOf({ landed: 3, order: 'PO-7', why: 'already' })).toEqual({ landed: 3, order: 'PO-7', why: null })
  })
})

describe('the line on the sheet', () => {
  it('says what landed and where to put it away from', () => {
    expect(landedWords({ landed: 2, order: 'PO-7', why: null })).toBe('2 lines from order PO-7 landed in Unsorted. Put the parts away from there.')
    expect(landedWords({ landed: 1, order: null, why: null })).toBe('1 line landed in Unsorted. Put the parts away from there.')
  })

  it('says an order that landed with an earlier load', () => {
    expect(landedWords({ landed: 0, order: 'PO-7', why: 'already' })).toBe('Order PO-7 landed in Unsorted with an earlier load.')
  })

  it('says nothing where the office lands the load from the bill', () => {
    for (const why of ['no_number', 'no_match', 'many', 'empty', 'no_place'] as const) expect(landedWords({ landed: 0, order: 'PO-7', why })).toBe('')
    expect(landedWords(null)).toBe('')
  })
})

describe('which press asks', () => {
  it('is an order with all of it here', () => {
    expect(shouldLand({ source: 'order' }, 'all')).toBe(true)
    expect(shouldLand({ source: 'order' }, 'short')).toBe(false)
    expect(shouldLand({ source: 'wait' }, 'all')).toBe(false)
  })
})
