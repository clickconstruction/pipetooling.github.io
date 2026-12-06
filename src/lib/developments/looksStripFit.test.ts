import { describe, expect, it } from 'vitest'
import { looksSlideAt, looksSpill, markLooksTight } from './looksStripFit'

describe('the Development strip · does the desk row fit (finding 968, second half)', () => {
  it('a look whose name ends inside it fits; one whose name runs past its edge, or whose ring starts before it, spills', () => {
    expect(looksSpill([{ left: 0, right: 100, contentLeft: 10, contentRight: 90 }])).toBe(false)
    expect(looksSpill([{ left: 0, right: 100, contentLeft: 10, contentRight: 100.4 }])).toBe(false)
    expect(looksSpill([{ left: 0, right: 100, contentLeft: 10, contentRight: 90 }, { left: 100, right: 180, contentLeft: 104, contentRight: 196 }])).toBe(true)
    expect(looksSpill([{ left: 100, right: 180, contentLeft: 92, contentRight: 170 }])).toBe(true)
    expect(looksSpill([])).toBe(false)
  })
  it('nothing slides until a spill is measured; then the row slides up to the widest width it spilled at', () => {
    const none = { looks: 8, width: 0 }
    expect(looksSlideAt(none, 8, 750)).toBe(false)
    expect(looksSlideAt(none, 8, 0)).toBe(false)
    expect(looksSlideAt(none, 8, null)).toBe(false)
    const tight = markLooksTight(none, 8, 750)
    expect(tight).toEqual({ looks: 8, width: 750 })
    expect(looksSlideAt(tight, 8, 750)).toBe(true)
    expect(looksSlideAt(tight, 8, 600)).toBe(true)
    // Wider than the spill: the desk row is tried again, and marks itself if it spills there too.
    expect(looksSlideAt(tight, 8, 900)).toBe(false)
    expect(markLooksTight(tight, 8, 900)).toEqual({ looks: 8, width: 900 })
    expect(markLooksTight(tight, 8, 700)).toBe(tight)
  })
  it('a site with a different count of looks starts again: six looks fit where eight did not', () => {
    const tight = { looks: 8, width: 750 }
    expect(looksSlideAt(tight, 6, 750)).toBe(false)
    expect(markLooksTight(tight, 6, 500)).toEqual({ looks: 6, width: 500 })
  })
})
