import { describe, expect, it } from 'vitest'
import { needsYouDashName, needsYouDeckEnter, needsYouDeckIndex, needsYouDeckSkip, needsYouDeckStep, needsYouDeckUpNext } from './needsYouDeck'

const deck = (...keys: string[]) => keys.map((key) => ({ key }))
const FIVE = deck('a', 'b', 'c', 'd', 'e')

describe('needsYouDeckIndex', () => {
  it('an empty list has no card', () => {
    expect(needsYouDeckIndex([], [], null)).toBe(-1)
  })

  it('opens on the first card', () => {
    expect(needsYouDeckIndex(FIVE, [], null)).toBe(0)
  })

  it('with nothing brought into view it is the first card not skipped', () => {
    expect(needsYouDeckIndex(FIVE, ['a', 'b'], null)).toBe(2)
  })

  it('holds the card in view by its key when a line joins or leaves ahead of it', () => {
    const view = { key: 'c', index: 2 }
    expect(needsYouDeckIndex(deck('new', 'a', 'b', 'c', 'd', 'e'), [], view)).toBe(3)
    expect(needsYouDeckIndex(deck('b', 'c', 'd', 'e'), [], view)).toBe(1)
  })

  it('a look shows a skipped card in its place', () => {
    expect(needsYouDeckIndex(FIVE, ['a', 'b'], { key: 'a', index: 0 })).toBe(0)
  })

  it('when the card in view leaves the list, the card that took its place shows', () => {
    expect(needsYouDeckIndex(deck('a', 'b', 'd', 'e'), [], { key: 'c', index: 2 })).toBe(2)
  })

  it('the last card leaving hands its place to the new last card', () => {
    expect(needsYouDeckIndex(deck('a', 'b', 'c', 'd'), [], { key: 'e', index: 4 })).toBe(3)
  })

  it('a card that left never hands its place to a skipped one while another is open', () => {
    expect(needsYouDeckIndex(deck('a', 'b', 'd', 'e'), ['d'], { key: 'c', index: 2 })).toBe(3)
    expect(needsYouDeckIndex(deck('a', 'b', 'c', 'd'), ['b', 'c', 'd'], { key: 'e', index: 4 })).toBe(0)
  })

  it('when every card left is skipped the place holds', () => {
    expect(needsYouDeckIndex(deck('a', 'b'), ['a', 'b'], { key: 'c', index: 2 })).toBe(1)
  })
})

describe('needsYouDeckStep', () => {
  it('moves one card along the list', () => {
    expect(needsYouDeckStep(1, 5, 1)).toBe(2)
    expect(needsYouDeckStep(1, 5, -1)).toBe(0)
  })

  it('there is no card before the first or after the last', () => {
    expect(needsYouDeckStep(0, 5, -1)).toBeNull()
    expect(needsYouDeckStep(4, 5, 1)).toBeNull()
    expect(needsYouDeckStep(0, 1, 1)).toBeNull()
  })
})

describe('needsYouDeckSkip', () => {
  it('lands on the next card and puts this one at the back of the round', () => {
    expect(needsYouDeckSkip(FIVE, [], 0)).toEqual({ skippedKeys: ['a'], index: 1 })
    expect(needsYouDeckSkip(FIVE, ['a'], 1)).toEqual({ skippedKeys: ['a', 'b'], index: 2 })
  })

  it('from a card the person swiped to, it goes on to the next card not skipped, not back to the top', () => {
    expect(needsYouDeckSkip(FIVE, [], 2)).toEqual({ skippedKeys: ['c'], index: 3 })
    expect(needsYouDeckSkip(FIVE, ['d'], 2)).toEqual({ skippedKeys: ['d', 'c'], index: 4 })
  })

  it('from the last card it goes round to the first card not skipped', () => {
    expect(needsYouDeckSkip(FIVE, ['a'], 4)).toEqual({ skippedKeys: ['a', 'e'], index: 1 })
  })

  it('once every card has been skipped the round starts over with this card at its back', () => {
    expect(needsYouDeckSkip(FIVE, ['a', 'b', 'c', 'd'], 4)).toEqual({ skippedKeys: ['e'], index: 0 })
    expect(needsYouDeckSkip(deck('a', 'b', 'c'), ['a', 'c'], 1)).toEqual({ skippedKeys: ['b'], index: 2 })
  })

  it('a card skipped a second time moves to the back, and a key that left the list is dropped', () => {
    expect(needsYouDeckSkip(FIVE, ['a', 'gone', 'b'], 0)).toEqual({ skippedKeys: ['b', 'a'], index: 2 })
  })

  it('one card alone has nowhere to go', () => {
    expect(needsYouDeckSkip(deck('a'), [], 0)).toEqual({ skippedKeys: ['a'], index: 0 })
  })
})

describe('needsYouDeckUpNext', () => {
  it('names the two cards a swipe left brings, and counts the rest', () => {
    expect(needsYouDeckUpNext(FIVE, 0)).toEqual({ next: [{ key: 'b' }, { key: 'c' }], more: 2 })
    expect(needsYouDeckUpNext(FIVE, 2)).toEqual({ next: [{ key: 'd' }, { key: 'e' }], more: 0 })
  })

  it('near the end it names what is left, and nothing after the last card', () => {
    expect(needsYouDeckUpNext(FIVE, 3)).toEqual({ next: [{ key: 'e' }], more: 0 })
    expect(needsYouDeckUpNext(FIVE, 4)).toEqual({ next: [], more: 0 })
    expect(needsYouDeckUpNext(FIVE, -1)).toEqual({ next: [], more: 0 })
  })
})

describe('needsYouDeckEnter', () => {
  it('a neighbour slides in from its side', () => {
    expect(needsYouDeckEnter(2, 3)).toEqual({ way: 1, kind: 'slide' })
    expect(needsYouDeckEnter(2, 1)).toEqual({ way: -1, kind: 'slide' })
  })

  it('a card further off arrives with a short slide', () => {
    expect(needsYouDeckEnter(0, 4)).toEqual({ way: 1, kind: 'nudge' })
    expect(needsYouDeckEnter(4, 0)).toEqual({ way: -1, kind: 'nudge' })
  })

  it('the same card is no move', () => {
    expect(needsYouDeckEnter(3, 3)).toBeNull()
  })
})

describe('needsYouDashName', () => {
  it('says the place and the title', () => {
    expect(needsYouDashName(2, 28, 'Team purchases waiting to be sorted')).toBe('Card 3 of 28: Team purchases waiting to be sorted')
  })
})
