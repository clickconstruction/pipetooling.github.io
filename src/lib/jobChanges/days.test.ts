import { describe, expect, it } from 'vitest'
import { dayWord, daysFrom, isYmd, weekOf, weekdayName } from './days'

// 2026-12-08 is a Tuesday.
const TODAY = '2026-12-08'

describe('isYmd', () => {
  it('takes a real calendar day and nothing else', () => {
    expect(isYmd('2026-12-08')).toBe(true)
    expect(isYmd(' 2026-12-08 ')).toBe(true)
    expect(isYmd('2026-02-30')).toBe(false)
    expect(isYmd('2026-12-08T14:13:00Z')).toBe(false)
    expect(isYmd('')).toBe(false)
    expect(isYmd(null)).toBe(false)
    expect(isYmd(undefined)).toBe(false)
  })
})

describe('daysFrom', () => {
  it('counts whole days, across a month and a year', () => {
    expect(daysFrom(TODAY, TODAY)).toBe(0)
    expect(daysFrom(TODAY, '2026-12-11')).toBe(3)
    expect(daysFrom(TODAY, '2026-12-07')).toBe(-1)
    expect(daysFrom('2026-12-31', '2027-01-01')).toBe(1)
    expect(daysFrom('2026-02-28', '2026-03-01')).toBe(1)
  })

  it('is null when either side is not a day', () => {
    expect(daysFrom('soon', TODAY)).toBeNull()
    expect(daysFrom(TODAY, null)).toBeNull()
  })
})

describe('weekOf', () => {
  it('is Monday to Sunday, the week helper_on_job reads', () => {
    expect(weekOf(TODAY)).toEqual({ firstDay: '2026-12-07', lastDay: '2026-12-13' })
  })

  it('keeps a Monday and a Sunday in their own week', () => {
    expect(weekOf('2026-12-07')).toEqual({ firstDay: '2026-12-07', lastDay: '2026-12-13' })
    expect(weekOf('2026-12-13')).toEqual({ firstDay: '2026-12-07', lastDay: '2026-12-13' })
    expect(weekOf('2026-12-14')).toEqual({ firstDay: '2026-12-14', lastDay: '2026-12-20' })
  })

  it('crosses a year', () => {
    expect(weekOf('2027-01-01')).toEqual({ firstDay: '2026-12-28', lastDay: '2027-01-03' })
  })

  it('is null for what is not a day', () => {
    expect(weekOf('today')).toBeNull()
    expect(weekOf(null)).toBeNull()
  })
})

describe('weekdayName', () => {
  it('names the day', () => {
    expect(weekdayName(TODAY)).toBe('Tuesday')
    expect(weekdayName('2026-12-13')).toBe('Sunday')
    expect(weekdayName('nope')).toBeNull()
  })
})

describe('dayWord', () => {
  it('says today and tomorrow', () => {
    expect(dayWord(TODAY, TODAY)).toBe('today')
    expect(dayWord('2026-12-09', TODAY)).toBe('tomorrow')
  })

  it('names the weekday inside the next six days', () => {
    expect(dayWord('2026-12-11', TODAY)).toBe('Friday')
    expect(dayWord('2026-12-14', TODAY)).toBe('Monday')
  })

  it('writes the date a week out, where the weekday alone would name the wrong week', () => {
    expect(dayWord('2026-12-15', TODAY)).toBe('Tue, Dec 15')
    expect(dayWord('2027-01-04', TODAY)).toBe('Mon, Jan 4')
  })

  it('writes the date for a day behind today', () => {
    expect(dayWord('2026-12-07', TODAY)).toBe('Mon, Dec 7')
  })

  it('is null when either side is not a day', () => {
    expect(dayWord(null, TODAY)).toBeNull()
    expect(dayWord('2026-12-09', '')).toBeNull()
  })
})
