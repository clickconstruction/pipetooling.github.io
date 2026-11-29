import { describe, expect, it } from 'vitest'
import { ICON_BADGE_PLACE, NAV_BADGE_STYLE, iconBadgeCovers, navBadgeWords } from './navBadgeStyle'

describe('a count on a header link', () => {
  it('says the number, or 99+ past ninety-nine', () => {
    expect(navBadgeWords(3)).toBe('3')
    expect(navBadgeWords(120)).toBe('99+')
  })
})

/**
 * The count on an icon press (finding 472, punch list #375). On a phone the Checklist count rides the gear and the
 * Jobs count the menu button. Placed in the press's own corner it covered most of the gear: the pill is 24 px square
 * with its ring, and the gear is a 20 px mark in the middle of a 36 or 44 px press.
 */
describe('a count on an icon press', () => {
  it('in the press’s own corner it covered most of a 20 px mark in a 36 px press, and a third in a 44 px one', () => {
    expect(iconBadgeCovers({ press: 36, mark: 20 }, { top: 0, right: 0 })).toBeCloseTo(0.64)
    expect(iconBadgeCovers({ press: 44, mark: 20 }, { top: 0, right: 0 })).toBeCloseTo(0.36)
  })

  it('placed out past the corner it covers under a fifth of the gear on the phone’s bar, and under two fifths in the smaller press', () => {
    expect(ICON_BADGE_PLACE).toEqual({ top: -3, right: -5 })
    expect(iconBadgeCovers({ press: 44, mark: 20 }, ICON_BADGE_PLACE)).toBeLessThan(0.2)
    expect(iconBadgeCovers({ press: 36, mark: 20 }, ICON_BADGE_PLACE)).toBeLessThan(0.4)
  })

  it('never goes higher than the bar’s 3 px of room above its presses', () => {
    expect(ICON_BADGE_PLACE.top).toBeGreaterThanOrEqual(-3)
  })

  it('the pill is the header’s own, 24 px with its ring', () => {
    expect(NAV_BADGE_STYLE.minWidth).toBe('1.25rem')
    expect(NAV_BADGE_STYLE.lineHeight).toBe('1.25rem')
    expect(NAV_BADGE_STYLE.border).toBe('2px solid var(--surface)')
  })
})
