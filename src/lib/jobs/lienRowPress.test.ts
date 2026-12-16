import { describe, expect, it } from 'vitest'
import { LIEN_ROW_PRESS_MIN_HEIGHT_PX, LIEN_ROW_PRESS_WIDTH_PX, lienRowPressBox, lienRowQuietBox } from './lienRowPress'

describe('the one press size on a computer’s To do list (punch list #460, step A)', () => {
  it('gives every press one width and one least height, with words that wrap', () => {
    const box = lienRowPressBox()
    expect(box.width).toBe(LIEN_ROW_PRESS_WIDTH_PX)
    expect(box.minHeight).toBe(LIEN_ROW_PRESS_MIN_HEIGHT_PX)
    expect(box.whiteSpace).toBe('normal')
    // The same box every time: a head's press and a row's cannot drift apart.
    expect(lienRowPressBox()).toEqual(box)
  })

  it('draws a second way out as words, smaller than a press and with no box of its own', () => {
    const quiet = lienRowQuietBox()
    expect(parseFloat(quiet.fontSize)).toBeLessThan(parseFloat(lienRowPressBox().fontSize))
    expect(quiet.padding).toBe('2px 0')
  })
})
