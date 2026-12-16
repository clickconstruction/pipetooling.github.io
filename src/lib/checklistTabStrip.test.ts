/**
 * The Checklist's lit tab on a phone (finding 955): seen whole, clear of the title that floats over the row's
 * right end. The measures are a 375 point phone's: a row 327 wide, a title 154 wide with its fade.
 */
import { describe, expect, it } from 'vitest'
import { TAB_STRIP_FADE_CLEAR_PX, TAB_STRIP_LEAD_PX, litTabScrollLeft } from './checklistTabStrip'

const PHONE = { stripWidth: 327, titleWidth: 154, scrollLeft: 0 }
// Today 0 to 80, History 80 to 170, Review 170 to 260, Manage 260 to 355.
const clear = PHONE.stripWidth - (PHONE.titleWidth - TAB_STRIP_FADE_CLEAR_PX)

describe('litTabScrollLeft', () => {
  it('leaves the row alone when the lit tab is seen whole, left of the title', () => {
    expect(litTabScrollLeft({ ...PHONE, tabLeft: 0, tabWidth: 80 })).toBeNull()
    expect(litTabScrollLeft({ ...PHONE, tabLeft: 80, tabWidth: 90 })).toBeNull()
  })

  it('brings a tab that lies under the title just left of it: inside the row’s width is not in view', () => {
    // Review: its right edge, 260, is inside the row's 327 and under the title, which starts near 189.
    expect(litTabScrollLeft({ ...PHONE, tabLeft: 170, tabWidth: 90 })).toBe(260 - clear)
    const after = { ...PHONE, scrollLeft: 260 - clear, tabLeft: 170, tabWidth: 90 }
    expect(litTabScrollLeft(after)).toBeNull()
  })

  it('brings a tab past the row’s right end just left of the title', () => {
    expect(litTabScrollLeft({ ...PHONE, tabLeft: 260, tabWidth: 95 })).toBe(355 - clear)
  })

  it('brings a tab off the left end to the row’s start, with its lead', () => {
    expect(litTabScrollLeft({ ...PHONE, scrollLeft: 166, tabLeft: 80, tabWidth: 90 })).toBe(80 - TAB_STRIP_LEAD_PX)
    expect(litTabScrollLeft({ ...PHONE, scrollLeft: 166, tabLeft: 0, tabWidth: 80 })).toBe(0)
  })

  it('shows the start of a tab wider than the clear room', () => {
    expect(litTabScrollLeft({ ...PHONE, tabLeft: 170, tabWidth: 240 })).toBe(170 - TAB_STRIP_LEAD_PX)
  })

  it('counts the whole row as clear when no title is drawn', () => {
    expect(litTabScrollLeft({ ...PHONE, titleWidth: 0, tabLeft: 170, tabWidth: 90 })).toBeNull()
    expect(litTabScrollLeft({ ...PHONE, titleWidth: 0, tabLeft: 260, tabWidth: 95 })).toBe(355 - 327)
  })
})
