/**
 * The Calendar's phone layout (findings 953 and 954): the month's name asks for no least width on a phone, and
 * an Upcoming row puts its date on a line of its own so the name reads across the row.
 */
import { describe, expect, it } from 'vitest'
import { monthNameMinWidth, upcomingRowLayout } from './calendarPhoneLayout'

describe('the month head row (finding 953)', () => {
  it('keeps the name’s room on a desk, so the arrows stay still from month to month', () => {
    expect(monthNameMinWidth(false)).toBe(200)
  })

  it('asks for no least width on a phone: two arrows, 200 points and Today do not fit 375', () => {
    expect(monthNameMinWidth(true)).toBe(0)
  })
})

describe('an Upcoming row (finding 954)', () => {
  it('is one line on a desk, with the date in a column of its own width', () => {
    const desk = upcomingRowLayout(false)
    expect(desk.row).toEqual({ display: 'flex', alignItems: 'center', gap: '1rem' })
    expect(desk.date).toEqual({ minWidth: 120 })
    expect(desk.status).toEqual({ marginLeft: 'auto' })
  })

  it('wraps on a phone, with the date on a line of its own and no least width', () => {
    const phone = upcomingRowLayout(true)
    expect(phone.row.flexWrap).toBe('wrap')
    expect(phone.date).toEqual({ flexBasis: '100%' })
    expect(phone.date.minWidth).toBeUndefined()
  })

  it('never breaks the status in two on a phone, and keeps it at the row’s right end', () => {
    const phone = upcomingRowLayout(true)
    expect(phone.status.whiteSpace).toBe('nowrap')
    expect(phone.status.marginLeft).toBe('auto')
  })
})
