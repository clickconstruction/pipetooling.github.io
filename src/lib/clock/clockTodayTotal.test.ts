import { describe, expect, it } from 'vitest'
import { clockTodayTotalSeconds } from './clockTodayTotal'

const at = (hhmmss: string) => `2026-12-07T${hhmmss}Z`
const now = new Date(at('17:07:19')).getTime()

describe('clockTodayTotalSeconds', () => {
  it('adds closed sessions and counts an open one to now', () => {
    expect(
      clockTodayTotalSeconds(
        [
          { clocked_in_at: at('15:00:00'), clocked_out_at: at('15:10:00') },
          { clocked_in_at: at('16:57:46'), clocked_out_at: null },
        ],
        now,
      ),
    ).toBe(600 + 573)
  })

  it('leaves out a session the office rejected (finding 1025)', () => {
    expect(
      clockTodayTotalSeconds(
        [
          { clocked_in_at: at('16:07:00'), clocked_out_at: at('16:09:48'), rejected_at: at('16:20:00') },
          { clocked_in_at: at('16:57:46'), clocked_out_at: null, rejected_at: null, revoked_at: null },
        ],
        now,
      ),
    ).toBe(573)
  })

  it('leaves out a session that was taken back', () => {
    expect(
      clockTodayTotalSeconds(
        [{ clocked_in_at: at('14:00:00'), clocked_out_at: at('15:00:00'), revoked_at: at('15:30:00') }],
        now,
      ),
    ).toBe(0)
  })

  it('reads zero with no session', () => {
    expect(clockTodayTotalSeconds([], now)).toBe(0)
  })
})
