import { describe, expect, it } from 'vitest'
import { dayWithItsYear } from './dayWithItsYear'

const TODAY = '2026-11-24'

describe('a day that says its year when it is not this year', () => {
  it('reads month and day alone inside this year', () => {
    expect(dayWithItsYear('2026-11-24', TODAY)).toBe('Nov 24')
    expect(dayWithItsYear('2026-01-01', TODAY)).toBe('Jan 1')
    expect(dayWithItsYear('2026-12-31', TODAY)).toBe('Dec 31')
  })

  it('names the year of a day in a later year, so next November is not read as this one', () => {
    expect(dayWithItsYear('2027-11-24', TODAY)).toBe('Nov 24, 2027')
    expect(dayWithItsYear('2027-01-05', TODAY)).toBe('Jan 5, 2027')
  })

  it('names the year of a day in an earlier year', () => {
    expect(dayWithItsYear('2025-12-30', TODAY)).toBe('Dec 30, 2025')
  })

  it('reads a stored instant by its first ten characters, the day as written', () => {
    expect(dayWithItsYear('2027-03-03T00:00:00Z', TODAY)).toBe('Mar 3, 2027')
  })

  it('is empty for no day, and hands back what it cannot read', () => {
    expect(dayWithItsYear(null, TODAY)).toBe('')
    expect(dayWithItsYear('', TODAY)).toBe('')
    expect(dayWithItsYear('soon', TODAY)).toBe('soon')
    expect(dayWithItsYear('2027-13-03', TODAY)).toBe('2027-13-03')
  })

  it('names the year when today itself cannot be read, since it cannot say the years match', () => {
    expect(dayWithItsYear('2026-11-24', '')).toBe('Nov 24, 2026')
  })
})
