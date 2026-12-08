import { describe, expect, it } from 'vitest'
import { formatLongDate, sanitizeScheduleDaysTyping, scheduleDaysTyped, scheduleDaysWords, scheduleFacts, scheduleSectionText } from './changeOrderSchedule'

describe('days', () => {
  it('typing keeps digits and a leading minus', () => {
    expect(sanitizeScheduleDaysTyping('+14 days')).toBe('14')
    expect(sanitizeScheduleDaysTyping('−3')).toBe('-3')
    expect(sanitizeScheduleDaysTyping('1-2')).toBe('12')
  })

  it('blank is not stated, zero is a statement', () => {
    expect(scheduleDaysTyped('')).toBeNull()
    expect(scheduleDaysTyped('-')).toBeNull()
    expect(scheduleDaysTyped(undefined)).toBeNull()
    expect(scheduleDaysTyped('0')).toBe(0)
    expect(scheduleDaysTyped('14')).toBe(14)
    expect(scheduleDaysTyped('-3')).toBe(-3)
  })

  it('reads as words', () => {
    expect(scheduleDaysWords(14)).toBe('14 days added')
    expect(scheduleDaysWords(1)).toBe('1 day added')
    expect(scheduleDaysWords(-3)).toBe('3 days removed')
    expect(scheduleDaysWords(0)).toBe('No change')
  })
})

describe('formatLongDate', () => {
  it('writes the day as typed, whatever the time zone', () => {
    expect(formatLongDate('2027-01-15')).toBe('January 15, 2027')
    expect(formatLongDate('2028-02-29')).toBe('February 29, 2028')
  })

  it('a day that does not exist is not a date', () => {
    expect(formatLongDate('2027-02-30')).toBeNull()
    expect(formatLongDate('2027-13-01')).toBeNull()
    expect(formatLongDate('')).toBeNull()
    expect(formatLongDate('next week')).toBeNull()
  })
})

describe('the schedule section', () => {
  it('prints the facts a line each above the narrative', () => {
    expect(scheduleSectionText({ scheduleDays: '14', revisedCompletionDate: '2027-01-15', impactOnSchedule: ' Tank delivery sets the dig date. ' })).toBe(
      'Change in contract time: 14 days added\nRevised completion date: January 15, 2027\n\nTank delivery sets the dig date.',
    )
  })

  it('with nothing stated the narrative stands alone, and with nothing at all it is empty', () => {
    expect(scheduleSectionText({ impactOnSchedule: '+2 days' })).toBe('+2 days')
    expect(scheduleSectionText({ scheduleDays: '', revisedCompletionDate: '', impactOnSchedule: '' })).toBe('')
    expect(scheduleFacts({ scheduleDays: '0', impactOnSchedule: '' })).toEqual([{ label: 'Change in contract time', value: 'No change' }])
  })
})
