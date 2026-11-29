
import { describe, expect, it } from 'vitest'
import { PORTAL_KEYS, pDate, pDateInItsYear, pWeekday, portalString, pt } from './portalI18n'

const blanks = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()

describe('the portal in two languages', () => {
  it('has English and Spanish for every key, with the same blanks', () => {
    const wrong = PORTAL_KEYS.filter((key) => {
      const { en, es } = portalString(key)
      return en.trim() === '' || es.trim() === '' || blanks(en).join() !== blanks(es).join()
    })
    expect(wrong).toEqual([])
  })

  it('fills the blanks', () => {
    expect(pt('es', 'todoDraw', { gc: 'Click', amount: '$92,000', project: 'Fair Oaks' })).toBe('Puede pedirle a Click $92,000 de Fair Oaks.')
  })

  it('writes dates the Spanish way', () => {
    expect(pDate('es', '2026-10-08')).toBe('8 oct')
    expect(pWeekday('es', '2026-10-08')).toBe('jue 8 oct')
    expect(pWeekday('en', '2026-10-08')).toBe('Thu Oct 8')
  })

  it('says late and the day they gave on the chip (owner, 2026-10-04)', () => {
    expect(pt('en', 'chipDayPassed', { date: pDate('en', '2026-09-30') })).toBe('late: you said Sep 30')
    expect(pt('es', 'chipDayPassed', { date: pDate('es', '2026-09-30') })).toBe('atrasado: dijo el 30 sep')
  })
})

describe('a day that names its year when it is not this year (punch list #416)', () => {
  it('reads month and day alone inside this year, in each language', () => {
    expect(pDateInItsYear('en', '2026-12-31', '2026-11-24')).toBe('Dec 31')
    expect(pDateInItsYear('es', '2026-12-31', '2026-11-24')).toBe('31 dic')
  })

  it('names the year of a day in another year, so a certificate good into next year is not read a year short', () => {
    expect(pDateInItsYear('en', '2027-11-24', '2026-11-24')).toBe('Nov 24, 2027')
    expect(pDateInItsYear('es', '2027-11-24', '2026-11-24')).toBe('24 nov 2027')
    expect(pDateInItsYear('en', '2025-12-30', '2026-01-04')).toBe('Dec 30, 2025')
    expect(pDateInItsYear('es', '2025-12-30', '2026-01-04')).toBe('30 dic 2025')
  })

  it('is nothing for no day, as pDate is', () => {
    expect(pDateInItsYear('en', null, '2026-11-24')).toBe('')
    expect(pDateInItsYear('es', null, '2026-11-24')).toBe('')
  })
})

