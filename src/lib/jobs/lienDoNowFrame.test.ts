import { describe, expect, it } from 'vitest'
import { LIEN_DO_NOW_MIN_LIST_PX, LIEN_DO_NOW_PINNED_FRAME, lienDoNowBarStuck, lienDoNowFrame, lienDoNowListInView, lienDoNowListRoom, lienDoNowListTop, lienDoNowPressBringsList } from './lienDoNowFrame'

const scrolls = (v: unknown) => v === 'auto' || v === 'scroll'

describe('lienDoNowFrame', () => {
  it('a computer is one page too, whatever its height (v2.9152, punch list #462): nothing is locked at the top', () => {
    const f = lienDoNowFrame(false)
    expect(f.mode).toBe('one-page')
    expect(f.frame.overflowY).toBe('auto')
    expect(f.frame.gridTemplateRows).toBeUndefined()
    expect(f.listScrolls).toBe(false)
  })

  it('the frame a tall computer had until v2.9152 is kept, unused, until the card’s step 3', () => {
    expect(LIEN_DO_NOW_PINNED_FRAME.mode).toBe('pinned')
    expect(LIEN_DO_NOW_PINNED_FRAME.frame.gridTemplateRows).toBe('auto auto minmax(0, 1fr)')
    expect(LIEN_DO_NOW_PINNED_FRAME.frame.overflow).toBe('hidden')
    expect(LIEN_DO_NOW_PINNED_FRAME.listScrolls).toBe(true)
  })

  it('a phone: the month, the find box and the list scroll as one page, so the rows are in reach', () => {
    const f = lienDoNowFrame(true)
    expect(f.mode).toBe('one-page')
    expect(f.frame.overflowY).toBe('auto')
    // No grid whose last row is "what is left": that row was 26 px tall under five stacked month cards.
    expect(f.frame.gridTemplateRows).toBeUndefined()
    expect(f.listScrolls).toBe(false)
  })

  it('exactly one thing scrolls, on a phone, on a computer and in the frame kept from before', () => {
    for (const f of [lienDoNowFrame(true), lienDoNowFrame(false), LIEN_DO_NOW_PINNED_FRAME]) {
      const frameScrolls = scrolls(f.frame.overflowY) || scrolls(f.frame.overflow)
      expect(frameScrolls).not.toBe(f.listScrolls)
    }
  })

  it('a phone never slides sideways', () => {
    expect(lienDoNowFrame(true).frame.overflowX).toBe('hidden')
  })
})

describe('lienDoNowListRoom', () => {
  it('is what the Board and the find box leave of the frame', () => {
    // Measured on 2026-11-15 at 1440 x 900: a 751 px frame, a 614 px Board, a 47 px find box.
    expect(lienDoNowListRoom({ frame: 751, board: 614, bar: 47 })).toBe(90)
    expect(lienDoNowListRoom({ frame: 1170, board: 560, bar: 47 })).toBe(563)
  })

  it('is zero, never negative, when the Board is taller than the frame', () => {
    expect(lienDoNowListRoom({ frame: 600, board: 646, bar: 47 })).toBe(0)
  })

  it('is unknown until the frame and the Board are measured; the find box may be missing', () => {
    expect(lienDoNowListRoom({ frame: null, board: 614, bar: 47 })).toBeNull()
    expect(lienDoNowListRoom({ frame: 751, board: 0, bar: 47 })).toBeNull()
    expect(lienDoNowListRoom({ frame: 751, board: 400, bar: null })).toBe(351)
  })
})

describe('lienDoNowFrame on a computer, whatever room the Board leaves (v2.9152)', () => {
  it('a laptop, where the list would have 90 px: one page, the list not its own scroller', () => {
    const f = lienDoNowFrame(false, { frame: 751, board: 614, bar: 47 })
    expect(f.mode).toBe('one-page')
    expect(f.listScrolls).toBe(false)
    expect(f.frame.overflowY).toBe('auto')
  })

  it('a tall screen, where the Board and a strip of list fit together: one page as well, the Board no longer held', () => {
    // The owner's screen of 2026-12-01: a 1,421 px frame, a 925 px Board and a 47 px find box left the list 449 px.
    const f = lienDoNowFrame(false, { frame: 1421, board: 925, bar: 47 })
    expect(f.mode).toBe('one-page')
    expect(f.listScrolls).toBe(false)
    expect(lienDoNowFrame(false, { frame: 1170, board: 560, bar: 47 }).mode).toBe('one-page')
  })

  it('at the old line, under it and with nothing measured the answer is the same', () => {
    expect(lienDoNowFrame(false, { frame: 600 + 47 + LIEN_DO_NOW_MIN_LIST_PX, board: 600, bar: 47 }).mode).toBe('one-page')
    expect(lienDoNowFrame(false, { frame: 600 + 47 + LIEN_DO_NOW_MIN_LIST_PX - 1, board: 600, bar: 47 }).mode).toBe('one-page')
    expect(lienDoNowFrame(false, null).mode).toBe('one-page')
    expect(lienDoNowFrame(false, { frame: null, board: null, bar: null }).mode).toBe('one-page')
    expect(lienDoNowFrame(true, { frame: 2000, board: 300, bar: 47 }).mode).toBe('one-page')
  })
})

describe('a pressed bin on one page (v2.9152)', () => {
  it('the list in view is what stands under the Board and the find box, down to the bottom of the scroller', () => {
    // A laptop at the top of the page: the Board ends 754 px down, the find box takes 47 and the frame ends at 891.
    expect(lienDoNowListInView({ boardBottom: 754, barHeight: 47, scrollerTop: 140, scrollerBottom: 891 })).toBe(90)
    // The owner's tall window: the Board ends at 1,065 and the frame at 1,561.
    expect(lienDoNowListInView({ boardBottom: 1065, barHeight: 47, scrollerTop: 140, scrollerBottom: 1561 })).toBe(449)
  })

  it('is zero, never negative, where the Board runs past the bottom, and unknown once the list’s start has scrolled past', () => {
    expect(lienDoNowListInView({ boardBottom: 1065, barHeight: 47, scrollerTop: 140, scrollerBottom: 891 })).toBe(0)
    expect(lienDoNowListInView({ boardBottom: -300, barHeight: 47, scrollerTop: 140, scrollerBottom: 891 })).toBeNull()
  })

  it('the press brings the list up unless a working list already stands under the Board', () => {
    expect(lienDoNowPressBringsList(90)).toBe(true)
    expect(lienDoNowPressBringsList(LIEN_DO_NOW_MIN_LIST_PX - 1)).toBe(true)
    expect(lienDoNowPressBringsList(LIEN_DO_NOW_MIN_LIST_PX)).toBe(false)
    expect(lienDoNowPressBringsList(449)).toBe(false)
    // A reader down the list who presses a count on the pinned find box is brought to the narrowed list's top.
    expect(lienDoNowPressBringsList(null)).toBe(true)
  })
})

describe('lienDoNowBarStuck', () => {
  it('is pinned once the page has moved and the bar has reached the top of the scroller', () => {
    expect(lienDoNowBarStuck({ barTop: 140, scrollerTop: 140, scrollTop: 620 })).toBe(true)
    expect(lienDoNowBarStuck({ barTop: 140.6, scrollerTop: 140, scrollTop: 620 })).toBe(true)
  })

  it('is not while the Board is still above it, or before anything has scrolled', () => {
    expect(lienDoNowBarStuck({ barTop: 420, scrollerTop: 140, scrollTop: 300 })).toBe(false)
    expect(lienDoNowBarStuck({ barTop: 140, scrollerTop: 140, scrollTop: 0 })).toBe(false)
  })
})

describe('lienDoNowListTop', () => {
  it('is where the Board ends inside the scroller, wherever the page stands now', () => {
    // At the top: the Board's bottom edge is 614 px under the scroller's top.
    expect(lienDoNowListTop({ boardBottom: 754, scrollerTop: 140, scrollTop: 0 })).toBe(614)
    // Deep in the list: the Board is far above the screen, and the answer is the same place.
    expect(lienDoNowListTop({ boardBottom: -446, scrollerTop: 140, scrollTop: 1200 })).toBe(614)
  })

  it('never asks for a place above the top', () => {
    expect(lienDoNowListTop({ boardBottom: 100, scrollerTop: 140, scrollTop: 0 })).toBe(0)
  })
})
