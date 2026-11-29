import { describe, expect, it } from 'vitest'
import { contrastRatio, over as laidOver, parseRgb } from './lens/lensAudit'
import { hexToRgba } from './lens/lensTokens'
import { TOAST_FILLS, TOAST_PRESS, TOAST_WORDS, type ToastKind } from './toastFills'

const WHITE = hexToRgba('#ffffff')
const under = (hex: string) => contrastRatio(WHITE, hexToRgba(hex))
const KINDS = Object.keys(TOAST_FILLS) as ToastKind[]

describe('a toast’s fills under its white words (finding 321)', () => {
  it('the words are white on every kind', () => {
    expect(TOAST_WORDS).toBe('white')
    expect(KINDS.sort()).toEqual(['error', 'info', 'success', 'warning'])
  })

  it.each(KINDS)('%s reads 4.5 to 1 or more, the floor for small words', (kind) => {
    expect(under(TOAST_FILLS[kind].bg)).toBeGreaterThanOrEqual(4.5)
  })

  it('the green and the blue are the fills the presses wear (v2.8364, v2.6218)', () => {
    expect(TOAST_FILLS.success.bg).toBe('#15803d')
    expect(TOAST_FILLS.info.bg).toBe('#2563eb')
  })

  it.each(KINDS)('%s’s edge is deeper than its fill, so the edge still shows', (kind) => {
    expect(under(TOAST_FILLS[kind].border)).toBeGreaterThan(under(TOAST_FILLS[kind].bg))
  })

  it('the four fills it replaced were all under the floor', () => {
    for (const old of ['#10b981', '#3b82f6', '#f59e0b', '#ef4444']) expect(under(old)).toBeLessThan(4.5)
  })
})

describe('a toast’s press under its white words (finding 355)', () => {
  /** The ground the press's words stand on: its wash laid over the toast's fill. */
  const ground = (wash: string, kind: ToastKind) => laidOver(parseRgb(wash)!, hexToRgba(TOAST_FILLS[kind].bg))
  const OLD_WASH = 'rgba(255, 255, 255, 0.18)'

  it.each(KINDS)('%s: the press’s words read 4.5 to 1 or more on its ground', (kind) => {
    expect(contrastRatio(WHITE, ground(TOAST_PRESS.wash, kind))).toBeGreaterThanOrEqual(4.5)
  })

  it.each(KINDS)('%s: the wash deepens the fill, so the press never reads paler than the toast’s own words', (kind) => {
    expect(contrastRatio(WHITE, ground(TOAST_PRESS.wash, kind))).toBeGreaterThan(under(TOAST_FILLS[kind].bg))
  })

  it.each(KINDS)('%s: the press’s edge reads 3 to 1 or more against its ground, so it still says it is a press', (kind) => {
    const edge = laidOver(parseRgb(TOAST_PRESS.border)!, hexToRgba(TOAST_FILLS[kind].bg))
    expect(contrastRatio(edge, ground(TOAST_PRESS.wash, kind))).toBeGreaterThanOrEqual(3)
  })

  it('the white wash it replaced lifted every kind’s ground under the floor', () => {
    const was = KINDS.map((kind) => contrastRatio(WHITE, ground(OLD_WASH, kind)))
    for (const ratio of was) expect(ratio).toBeLessThan(4.5)
    // As measured on the scratch page when finding 321 was built: 3.62 to 3.89 to 1.
    expect(Math.min(...was)).toBeCloseTo(3.62, 1)
    expect(Math.max(...was)).toBeCloseTo(3.89, 1)
  })
})
