import { describe, expect, it } from 'vitest'
import {
  CARRIED_CHIP,
  CARRIED_ON_CHIP,
  CLOCK_CARRY_OFF_HINT,
  CLOCK_CARRY_ON_HINT,
  CLOCK_READS_AFTER_DAY_TURN_MS,
  NO_CLOCK_CARRY_MARKS,
  clockCarryMarksOf,
  clockCarryLockTitle,
  clockCarrySavedWords,
  companyDayTurned,
} from './clockCarry'

describe('the clock carries past midnight', () => {
  it('names the two halves of each carried night', () => {
    const marks = clockCarryMarksOf([
      { id: 'tue-midnight', carried_from_session_id: 'mon-night' },
      { id: 'thu-midnight', carried_from_session_id: 'wed-night' },
    ])
    expect([...marks.carried].sort()).toEqual(['thu-midnight', 'tue-midnight'])
    expect([...marks.carriedOn].sort()).toEqual(['mon-night', 'wed-night'])
    expect(clockCarryMarksOf([]).carried.size).toBe(0)
    expect(NO_CLOCK_CARRY_MARKS.carriedOn.size).toBe(0)
  })

  it('says what the switch does, on and off', () => {
    expect(CLOCK_CARRY_ON_HINT).toContain('12:00 AM')
    expect(CLOCK_CARRY_OFF_HINT).toContain('11:59 PM')
    expect(clockCarrySavedWords(true)).toBe('Their clock now carries past midnight.')
    expect(clockCarrySavedWords(false)).toBe('Their clock stops at 11:59 PM again.')
  })

  it('says why a person cannot press it', () => {
    expect(clockCarryLockTitle(true)).toContain('their own account')
    expect(clockCarryLockTitle(false)).toContain('The office changes this')
  })

  it('gives the two halves of a night different chips', () => {
    expect(CARRIED_CHIP).not.toBe(CARRIED_ON_CHIP)
  })

  it('reads the clock at the turn of the day, after the first carry and after the last', () => {
    expect(CLOCK_READS_AFTER_DAY_TURN_MS[0]).toBe(0)
    // The carry runs on the scheduler's minute, so the second read waits out one whole minute.
    expect(CLOCK_READS_AFTER_DAY_TURN_MS[1]).toBeGreaterThan(60_000)
    // The carry's window is the five minutes after midnight.
    expect(CLOCK_READS_AFTER_DAY_TURN_MS[CLOCK_READS_AFTER_DAY_TURN_MS.length - 1]).toBeGreaterThan(5 * 60_000)
    expect([...CLOCK_READS_AFTER_DAY_TURN_MS]).toEqual([...CLOCK_READS_AFTER_DAY_TURN_MS].sort((a, b) => a - b))
  })

  it('knows the day turned, and that a first look is no turn', () => {
    expect(companyDayTurned('2026-03-03', '2026-03-04')).toBe(true)
    expect(companyDayTurned('2026-03-03', '2026-03-03')).toBe(false)
    expect(companyDayTurned(null, '2026-03-04')).toBe(false)
    expect(companyDayTurned('2026-03-03', '')).toBe(false)
  })
})
