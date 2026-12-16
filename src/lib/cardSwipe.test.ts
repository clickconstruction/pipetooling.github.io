import { describe, expect, it } from 'vitest'
import {
  CARD_SWIPE_GAP,
  cardSwipeAxis,
  cardSwipeFarAt,
  cardSwipeFrameHeight,
  cardSwipeOffset,
  cardSwipeProgress,
  cardSwipeSettle,
  cardSwipeSettleMs,
  cardSwipeVelocity,
} from './cardSwipe'

const BOTH = { hasEarlier: true, hasNext: true }
const FIRST = { hasEarlier: false, hasNext: true }
const LAST = { hasEarlier: true, hasNext: false }

describe('cardSwipeAxis', () => {
  it('a touch that has barely moved is not decided', () => {
    expect(cardSwipeAxis(5, 5)).toBe('undecided')
    expect(cardSwipeAxis(-7, 0)).toBe('undecided')
  })

  it('a move clearly across is a swipe, either way', () => {
    expect(cardSwipeAxis(12, 2)).toBe('across')
    expect(cardSwipeAxis(-30, 10)).toBe('across')
  })

  it('a move down, or one on the diagonal, scrolls the page', () => {
    expect(cardSwipeAxis(2, 14)).toBe('down')
    expect(cardSwipeAxis(10, 10)).toBe('down')
    expect(cardSwipeAxis(-11, 10)).toBe('down')
  })
})

describe('cardSwipeOffset', () => {
  it('toward a neighbour the card follows the finger', () => {
    expect(cardSwipeOffset(-80, 340, BOTH)).toBe(-80)
    expect(cardSwipeOffset(64, 340, BOTH)).toBe(64)
  })

  it('never travels past one card', () => {
    expect(cardSwipeOffset(-900, 340, BOTH)).toBe(-340)
    expect(cardSwipeOffset(900, 340, BOTH)).toBe(340)
  })

  it('before the first card and after the last it resists', () => {
    const pulledRight = cardSwipeOffset(100, 340, FIRST)
    expect(pulledRight).toBeGreaterThan(0)
    expect(pulledRight).toBeLessThan(50)
    const pulledLeft = cardSwipeOffset(-100, 340, LAST)
    expect(pulledLeft).toBeCloseTo(-pulledRight, 6)
    // The open side of the same card still follows.
    expect(cardSwipeOffset(-100, 340, FIRST)).toBe(-100)
  })

  it('a card that resists moves less the further it is pulled, and never past two fifths of its width', () => {
    const a = cardSwipeOffset(100, 340, FIRST)
    const b = cardSwipeOffset(200, 340, FIRST)
    const c = cardSwipeOffset(5000, 340, FIRST)
    expect(b - a).toBeLessThan(a)
    expect(c).toBeLessThan(340 * 0.4)
  })

  it('a frame with no width moves nothing', () => {
    expect(cardSwipeOffset(-80, 0, BOTH)).toBe(0)
  })
})

describe('cardSwipeSettle', () => {
  const at = (dx: number, velocity = 0, ends = BOTH) => cardSwipeSettle({ dx, velocity, width: 340, ...ends })

  it('let go short of the mark, the card stays', () => {
    expect(at(-60)).toBe(0)
    expect(at(60)).toBe(0)
  })

  it('let go past the mark, the deck moves: left is the next card, right the one before', () => {
    expect(cardSwipeFarAt(340)).toBe(102)
    expect(at(-110)).toBe(1)
    expect(at(110)).toBe(-1)
  })

  it('a flick counts, short of the mark', () => {
    expect(at(-40, -0.6)).toBe(1)
    expect(at(40, 0.6)).toBe(-1)
  })

  it('a flick that has hardly moved the card is not one', () => {
    expect(at(-12, -0.9)).toBe(0)
  })

  it('a flick back keeps the card, however far it had gone', () => {
    expect(at(-200, 0.6)).toBe(0)
    expect(at(200, -0.6)).toBe(0)
  })

  it('a side with no card never moves', () => {
    expect(at(300, 1.2, FIRST)).toBe(0)
    expect(at(-300, -1.2, LAST)).toBe(0)
    expect(at(-300, -1.2, FIRST)).toBe(1)
  })

  it('a wide card settles at 140 px, not three tenths of a desk', () => {
    expect(cardSwipeFarAt(900)).toBe(140)
    expect(cardSwipeSettle({ dx: -150, velocity: 0, width: 900, ...BOTH })).toBe(1)
  })

  it('no move is no move', () => {
    expect(at(0, 2)).toBe(0)
  })
})

describe('cardSwipeVelocity', () => {
  it('reads the last tenth of a second', () => {
    const v = cardSwipeVelocity([
      { x: 300, t: 0 },
      { x: 280, t: 400 },
      { x: 240, t: 450 },
      { x: 200, t: 500 },
    ])
    expect(v).toBeCloseTo(-0.8, 6)
  })

  it('a finger that stopped before it lifted has no speed', () => {
    expect(
      cardSwipeVelocity([
        { x: 300, t: 0 },
        { x: 100, t: 80 },
        { x: 100, t: 400 },
      ]),
    ).toBe(0)
  })

  it('one sample, or none, is no speed', () => {
    expect(cardSwipeVelocity([])).toBe(0)
    expect(cardSwipeVelocity([{ x: 4, t: 9 }])).toBe(0)
  })
})

describe('cardSwipeSettleMs', () => {
  it('is short for a spring back and never long for a whole card', () => {
    expect(cardSwipeSettleMs(30)).toBe(150)
    expect(cardSwipeSettleMs(352)).toBe(260)
    expect(cardSwipeSettleMs(220)).toBe(200)
  })

  it('a flick settles sooner', () => {
    expect(cardSwipeSettleMs(300, -2)).toBe(150)
  })
})

describe('cardSwipeProgress', () => {
  it('runs from 0 at rest to 1 on the neighbour', () => {
    expect(cardSwipeProgress(0, 340)).toBe(0)
    expect(cardSwipeProgress(-(340 + CARD_SWIPE_GAP), 340)).toBe(1)
    expect(cardSwipeProgress(180, 340)).toBeCloseTo(0.5, 6)
    expect(cardSwipeProgress(50, 0)).toBe(0)
  })

  it('counts the gap the frame gives', () => {
    expect(cardSwipeProgress(-176, 340, 12)).toBeCloseTo(0.5, 6)
  })
})

describe('cardSwipeFrameHeight', () => {
  it('grows with the move toward a taller card', () => {
    expect(cardSwipeFrameHeight(200, 260, 0)).toBe(200)
    expect(cardSwipeFrameHeight(200, 260, 0.5)).toBe(230)
    expect(cardSwipeFrameHeight(200, 260, 1)).toBe(260)
  })

  it('holds toward a shorter card, so the card under the finger is never cut', () => {
    expect(cardSwipeFrameHeight(260, 200, 0.5)).toBe(260)
    expect(cardSwipeFrameHeight(260, 200, 1)).toBe(260)
  })

  it('never reads a progress outside the move', () => {
    expect(cardSwipeFrameHeight(200, 260, 4)).toBe(260)
    expect(cardSwipeFrameHeight(200, 260, -1)).toBe(200)
  })
})
