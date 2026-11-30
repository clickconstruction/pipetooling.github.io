import { describe, expect, it } from 'vitest'
import { SIGNATURE_CANVAS_FALLBACK, signatureCanvasSize } from './signatureCanvasSize'

describe('signatureCanvasSize (finding 681)', () => {
  it('a phone’s pad holds a picture as wide as its box, so a finger 208 in draws 208 in', () => {
    // An iPhone SE: the card leaves the pad 283 by 158 inside its border, two dots a point.
    const size = signatureCanvasSize(283, 158, 2)
    expect(size).toEqual({ width: 566, height: 316, ratio: 2 })
    // The library draws at the finger's page distance; the drawing is scaled by `ratio`; the box shows the
    // picture at 1 / ratio. So the ink stands where the finger is.
    const finger = 208
    expect((finger * size.ratio * 283) / size.width).toBeCloseTo(finger, 6)
  })

  it('the old picture, 400 wide in a 285 box, put that finger’s ink at 148', () => {
    expect(Math.round((208 * 285) / 400)).toBe(148)
  })

  it('a desk’s pad at one dot a point is its box, dot for dot', () => {
    expect(signatureCanvasSize(398, 158, 1)).toEqual({ width: 398, height: 158, ratio: 1 })
  })

  it('never sharper than two dots a point, never under one', () => {
    expect(signatureCanvasSize(283, 158, 3)).toEqual({ width: 566, height: 316, ratio: 2 })
    expect(signatureCanvasSize(283, 158, 0.5)).toEqual({ width: 283, height: 158, ratio: 1 })
    expect(signatureCanvasSize(283, 158, undefined)).toEqual({ width: 283, height: 158, ratio: 1 })
    expect(signatureCanvasSize(283, 158, Number.NaN)).toEqual({ width: 283, height: 158, ratio: 1 })
  })

  it('a half dot rounds to a whole one', () => {
    expect(signatureCanvasSize(283.5, 158.25, 2)).toEqual({ width: 567, height: 317, ratio: 2 })
  })

  it('a box not laid out yet keeps the size the pad always had', () => {
    expect(signatureCanvasSize(0, 0, 2)).toEqual(SIGNATURE_CANVAS_FALLBACK)
    expect(signatureCanvasSize(283, 0, 2)).toEqual(SIGNATURE_CANVAS_FALLBACK)
    expect(signatureCanvasSize(Number.NaN, 158, 2)).toEqual(SIGNATURE_CANVAS_FALLBACK)
  })
})
