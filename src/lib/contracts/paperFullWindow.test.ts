import { describe, expect, it } from 'vitest'
import { PAPER_FULL_WINDOW_WORDS, readPlace, scrollTopForPlace, tabWrap } from './paperFullWindow'

describe('the paper over the whole window (v2.9279)', () => {
  it('names its two presses in both languages, and the window by its paper', () => {
    expect(PAPER_FULL_WINDOW_WORDS.en.open).toBe('Full screen')
    expect(PAPER_FULL_WINDOW_WORDS.en.back).toBe('Back to signing')
    expect(PAPER_FULL_WINDOW_WORDS.en.windowName('Vendor Secrecy Agreement')).toBe('Vendor Secrecy Agreement, full screen')
    expect(PAPER_FULL_WINDOW_WORDS.es.open).toBe('Pantalla completa')
    expect(PAPER_FULL_WINDOW_WORDS.es.back).toBe('Volver a firmar')
  })

  it('reads the place as a share of the way down', () => {
    expect(readPlace({ scrollTop: 0, scrollHeight: 1420, clientHeight: 420 })).toBe(0)
    expect(readPlace({ scrollTop: 250, scrollHeight: 1420, clientHeight: 420 })).toBe(0.25)
    expect(readPlace({ scrollTop: 1000, scrollHeight: 1420, clientHeight: 420 })).toBe(1)
  })

  it('a box with nothing to scroll is at the top', () => {
    expect(readPlace({ scrollTop: 0, scrollHeight: 300, clientHeight: 420 })).toBe(0)
    expect(readPlace({ scrollTop: 40, scrollHeight: 420, clientHeight: 420 })).toBe(0)
    expect(readPlace({ scrollTop: Number.NaN, scrollHeight: 1420, clientHeight: 420 })).toBe(0)
  })

  it('never reads a place past either end', () => {
    expect(readPlace({ scrollTop: -30, scrollHeight: 1420, clientHeight: 420 })).toBe(0)
    expect(readPlace({ scrollTop: 5000, scrollHeight: 1420, clientHeight: 420 })).toBe(1)
  })

  it('stands at the same share in a box of another size', () => {
    // A quarter of the way down the half-screen box is a quarter of the way down the whole window.
    const place = readPlace({ scrollTop: 250, scrollHeight: 1420, clientHeight: 420 })
    expect(scrollTopForPlace(place, { scrollHeight: 1700, clientHeight: 900 })).toBe(200)
    // And back again.
    const back = readPlace({ scrollTop: 200, scrollHeight: 1700, clientHeight: 900 })
    expect(scrollTopForPlace(back, { scrollHeight: 1420, clientHeight: 420 })).toBe(250)
  })

  it('the end stays the end, and the top stays the top', () => {
    expect(scrollTopForPlace(1, { scrollHeight: 1700, clientHeight: 900 })).toBe(800)
    expect(scrollTopForPlace(0, { scrollHeight: 1700, clientHeight: 900 })).toBe(0)
  })

  it('a place that is no number, or a window with nothing to scroll, is the top', () => {
    expect(scrollTopForPlace(Number.NaN, { scrollHeight: 1700, clientHeight: 900 })).toBe(0)
    expect(scrollTopForPlace(0.5, { scrollHeight: 600, clientHeight: 900 })).toBe(0)
    expect(scrollTopForPlace(7, { scrollHeight: 1700, clientHeight: 900 })).toBe(800)
  })

  it('Tab wraps at the ends of the window and is left alone between them', () => {
    expect(tabWrap(3, 2, false)).toBe(0)
    expect(tabWrap(3, 0, true)).toBe(2)
    expect(tabWrap(3, 1, false)).toBeNull()
    expect(tabWrap(3, 1, true)).toBeNull()
  })

  it('Tab from outside the window lands inside it', () => {
    expect(tabWrap(3, -1, false)).toBe(0)
    expect(tabWrap(3, -1, true)).toBe(2)
    expect(tabWrap(0, -1, false)).toBeNull()
  })
})
