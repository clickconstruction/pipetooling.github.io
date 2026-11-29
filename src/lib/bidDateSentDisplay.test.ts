import { describe, expect, it } from 'vitest'
import { calendarDaysSinceSentDay, sentDayLine } from './bidDateSentDisplay'
import { plainWordsFailures } from './plainWords'

/**
 * Finding 559: under a Bid Date Sent still to come, Edit Bid read *Sent 0 days ago (by calendar date).* The count
 * stopped at zero, so a day ahead and today read alike. Both days are plain days and are never read as instants.
 */
describe('the days from the sent day to today', () => {
  it('counts whole days, zero for today and below zero for a day still to come', () => {
    expect(calendarDaysSinceSentDay('2026-11-28', '2026-11-29')).toBe(1)
    expect(calendarDaysSinceSentDay('2026-11-29', '2026-11-29')).toBe(0)
    expect(calendarDaysSinceSentDay('2026-12-01', '2026-11-29')).toBe(-2)
    // Across a month and a clock change, a day is still a day.
    expect(calendarDaysSinceSentDay('2026-10-30', '2026-11-02')).toBe(3)
    expect(calendarDaysSinceSentDay('2026-03-07', '2026-03-09')).toBe(2)
  })

  it('takes the day off a stored value with a time, and answers null for no day', () => {
    expect(calendarDaysSinceSentDay('2026-11-28T23:30:00Z', '2026-11-29')).toBe(1)
    expect(calendarDaysSinceSentDay('', '2026-11-29')).toBeNull()
    expect(calendarDaysSinceSentDay('soon', '2026-11-29')).toBeNull()
    expect(calendarDaysSinceSentDay('2026-11-28', '')).toBeNull()
  })
})

describe('the line under Bid Date Sent (finding 559)', () => {
  const today = '2026-11-29'

  it('a day still to come is not read as sent', () => {
    expect(sentDayLine('2026-12-01', today)).toBe('This day is still to come. It is 2 days ahead.')
    expect(sentDayLine('2026-11-30', today)).toBe('This day is still to come. It is tomorrow.')
    expect(sentDayLine('2026-12-01', today)).not.toContain('ago')
  })

  it('today reads as today, and a day gone by reads its days', () => {
    expect(sentDayLine(today, today)).toBe('Sent today.')
    expect(sentDayLine('2026-11-28', today)).toBe('Sent 1 day ago (by calendar date).')
    expect(sentDayLine('2026-11-19', today)).toBe('Sent 10 days ago (by calendar date).')
  })

  it('says nothing for no day', () => {
    expect(sentDayLine('', today)).toBe('')
  })

  it('the new words pass the plain-words rules', () => {
    for (const line of [sentDayLine('2026-12-01', today), sentDayLine('2026-11-30', today), sentDayLine(today, today)]) expect(plainWordsFailures(line), line).toEqual([])
  })
})
