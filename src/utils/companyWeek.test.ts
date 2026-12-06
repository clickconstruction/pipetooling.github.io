import { describe, expect, it } from 'vitest'
import { companyWeekRangeAt } from './companyWeek'
import { getDefaultWeekRange } from './dateUtils'

describe('companyWeekRangeAt', () => {
  it('stays in the week that is ending while the company is still in its Saturday', () => {
    // Finding 900: 05:21 UTC on Dec 6 is Saturday night for the company and already Sunday to the east.
    expect(companyWeekRangeAt(Date.parse('2026-12-06T05:21:00Z'))).toEqual({ start: '2026-11-29', end: '2026-12-05' })
    expect(companyWeekRangeAt(Date.parse('2026-12-06T05:59:59Z'))).toEqual({ start: '2026-11-29', end: '2026-12-05' })
  })

  it('moves to the new week at the company’s own midnight on Sunday', () => {
    expect(companyWeekRangeAt(Date.parse('2026-12-06T06:00:00Z'))).toEqual({ start: '2026-12-06', end: '2026-12-12' })
    // A device to the west is still in its Saturday here: the company's week has turned all the same.
    expect(companyWeekRangeAt(Date.parse('2026-12-06T07:30:00Z'))).toEqual({ start: '2026-12-06', end: '2026-12-12' })
  })

  it('holds one week from Sunday to Saturday', () => {
    const week = { start: '2026-12-06', end: '2026-12-12' }
    expect(companyWeekRangeAt(Date.parse('2026-12-06T18:00:00Z'))).toEqual(week)
    expect(companyWeekRangeAt(Date.parse('2026-12-09T18:00:00Z'))).toEqual(week)
    expect(companyWeekRangeAt(Date.parse('2026-12-12T18:00:00Z'))).toEqual(week)
  })

  it('crosses a month and a year, and the summer clock', () => {
    expect(companyWeekRangeAt(Date.parse('2027-01-01T18:00:00Z'))).toEqual({ start: '2026-12-27', end: '2027-01-02' })
    // Central Daylight Time: Saturday 23:30 is 04:30 UTC on the Sunday.
    expect(companyWeekRangeAt(Date.parse('2026-07-05T04:30:00Z'))).toEqual({ start: '2026-06-28', end: '2026-07-04' })
    expect(companyWeekRangeAt(Date.parse('2026-07-05T05:00:00Z'))).toEqual({ start: '2026-07-05', end: '2026-07-11' })
  })
})

describe('companyWeekRangeAt beside getDefaultWeekRange', () => {
  it('answers what the house helper answers for this moment', () => {
    const before = companyWeekRangeAt(Date.now())
    const got = getDefaultWeekRange()
    const after = companyWeekRangeAt(Date.now())
    expect([before, after]).toContainEqual(got)
  })
})
