import { describe, expect, it } from 'vitest'
import { parsePushHours, pushDecision, type PushHoursByUser } from '../messages/pushHours'
import { JOB_CHANGE_QUIET_HOURS, withQuietHours } from './quietHours'

/** Chicago (CST, UTC-6) on Tue Dec 8, 2026, as ISO. Nothing here is a real row. */
const at = (hhmm: string) => new Date(Date.UTC(2026, 11, 8, Number(hhmm.slice(0, 2)) + 6, Number(hhmm.slice(3)))).toISOString()

describe('JOB_CHANGE_QUIET_HOURS', () => {
  it('is 6 AM to 8 PM, every day', () => {
    expect(JOB_CHANGE_QUIET_HOURS).toMatchObject({ days: [0, 1, 2, 3, 4, 5, 6], opens: '06:00', closes: '20:00', always: false })
  })
})

describe('withQuietHours', () => {
  const mornings = parsePushHours({ days: [0, 1, 2, 3, 4, 5, 6], opens: '06:00', closes: '12:00' })
  const hours: PushHoursByUser = new Map([
    ['u-own', mornings],
    ['u-bad', null],
  ])

  it('keeps a person’s own hours and gives the quiet hours to the people named who set none', () => {
    const got = withQuietHours(hours, ['u-own', 'u-none', 'u-bad', ''])
    expect(got.get('u-own')).toBe(mornings)
    expect(got.get('u-none')).toBe(JOB_CHANGE_QUIET_HOURS)
    expect(got.get('u-bad')).toBe(JOB_CHANGE_QUIET_HOURS)
    expect(got.has('')).toBe(false)
  })

  it('leaves the map it was handed alone, and adds nobody who was not named', () => {
    const got = withQuietHours(hours, ['u-none'])
    expect(hours.has('u-none')).toBe(false)
    expect(got.has('u-else')).toBe(false)
  })

  it('holds a person with no hours at 9 PM and at 5:59 AM, and pushes them at 6 AM and at 7:59 PM', () => {
    const quiet = withQuietHours(new Map(), ['u-none'])
    const held = (hhmm: string) => pushDecision({ userIds: ['u-none'] }, quiet, at(hhmm)).held.length === 1
    expect(held('21:00')).toBe(true)
    expect(held('05:59')).toBe(true)
    expect(held('06:00')).toBe(false)
    expect(held('19:59')).toBe(false)
    expect(held('20:00')).toBe(true)
  })

  it('says when a held person is back: 6 AM the next morning', () => {
    const quiet = withQuietHours(new Map(), ['u-none'])
    expect(pushDecision({ userIds: ['u-none'] }, quiet, at('21:00')).held[0]!.backAt).toBe(new Date(Date.UTC(2026, 11, 9, 12, 0)).toISOString())
  })

  it('pushes a person at 9 PM whose own hours say so', () => {
    const late = parsePushHours({ days: [0, 1, 2, 3, 4, 5, 6], opens: '06:00', closes: '23:00' })
    const got = withQuietHours(new Map([['u-late', late]]), ['u-late'])
    expect(pushDecision({ userIds: ['u-late'] }, got, at('21:00')).send).toEqual(['u-late'])
  })
})
