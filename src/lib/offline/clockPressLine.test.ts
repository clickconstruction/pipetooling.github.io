import { describe, expect, it } from 'vitest'
import { appTzWallTimeMs, formatDenverTimeOnly } from '../../utils/dateUtils'
import { clockAsReadOf, clockPressLineWords } from './clockPressLine'
import { markRefused, markSending, markSent, newPress } from './outbox'
import { pendingOpenSession, pressIdOfSession, pressSessionId } from './pendingSession'

const DAY = '2026-10-29'
const at = (h: number, m: number) => appTzWallTimeMs(DAY, h, m)
const fmt = formatDenverTimeOnly

const clockIn = newPress({ id: 'p-in', seq: 1, kind: 'clock-in' as const, userId: 'u1', pressedAt: at(7, 58), payload: { jobLedgerId: 'j1', bidId: null, notes: 'Rough in', travel: 'on-site' as const } })
const note = newPress({ id: 'p-note', seq: 2, kind: 'job-note' as const, userId: 'u1', pressedAt: at(8, 12), payload: { jobId: 'j1', body: 'x' } })

describe('clockPressLineWords · the line beside the clock', () => {
  it('is nothing when no clock press went through the queue', () => {
    expect(clockPressLineWords([], at(9, 0))).toBeNull()
    expect(clockPressLineWords([note], at(9, 0))).toBeNull()
  })

  it('amber while waiting, then sending', () => {
    expect(clockPressLineWords([clockIn], at(8, 0))).toEqual({ tone: 'amber', text: `Clock in pressed at ${fmt(at(7, 58))} · waiting to send`, fix: false, pressId: 'p-in' })
    expect(clockPressLineWords([markSending(clockIn, at(8, 0))], at(8, 0))?.text).toBe(`Clock in pressed at ${fmt(at(7, 58))} · sending…`)
  })

  it('green once it landed, for the day', () => {
    const words = clockPressLineWords([markSent(clockIn, {}, at(8, 11))], at(15, 0))
    expect(words).toEqual({ tone: 'green', text: `Clock in ${fmt(at(7, 58))} · sent ${fmt(at(8, 11))} ✓`, fix: false, pressId: 'p-in' })
  })

  it('red with Fix when the office refused it or it waited past the morning', () => {
    const refused = clockPressLineWords([markRefused(clockIn, { message: 'No.', code: null })], at(9, 0))
    expect(refused?.tone).toBe('red')
    expect(refused?.fix).toBe(true)
    expect(refused?.text).toBe(`Clock in ${fmt(at(7, 58))} · could not be sent`)
    expect(clockPressLineWords([clockIn], appTzWallTimeMs('2026-10-30', 6, 30))?.tone).toBe('red')
  })

  it('speaks for the newest clock press', () => {
    const out = newPress({ id: 'p-out', seq: 3, kind: 'clock-out' as const, userId: 'u1', pressedAt: at(16, 6), payload: { sessionId: 's1', sessionPressId: null, jobLedgerId: 'j1', bidId: null, notes: '' } })
    expect(clockPressLineWords([markSent(clockIn, {}, at(8, 11)), out], at(16, 7))?.text).toBe(`Clock out pressed at ${fmt(at(16, 6))} · waiting to send`)
  })
})

describe('the green line leaves once the clock has moved on (punch list #473, call W5)', () => {
  const sentIn = markSent(clockIn, { session_id: 's1' }, at(8, 11))
  const out = newPress({ id: 'p-out', seq: 3, kind: 'clock-out' as const, userId: 'u1', pressedAt: at(12, 0), payload: { sessionId: 's1', sessionPressId: null, jobLedgerId: 'j1', bidId: null, notes: '' } })
  const sentOut = markSent(out, {}, at(12, 0))
  const line = (presses: Parameters<typeof clockPressLineWords>[0], clock: Parameters<typeof clockPressLineWords>[3]) => clockPressLineWords(presses, at(15, 0), fmt, clock)

  it('keeps Clock in sent while the person is on the clock in the session it started', () => {
    expect(line([sentIn], { openSessionId: 's1', lastClosed: null })?.tone).toBe('green')
    // The session can still be drawn from the press for a moment after it lands.
    expect(line([sentIn], { openSessionId: 'press:p-in', lastClosed: null })?.tone).toBe('green')
    // With no read landed the line stands as the queue knows it.
    expect(line([sentIn], null)?.tone).toBe('green')
    expect(line([sentIn], undefined)?.tone).toBe('green')
    // While the first read is on its way a sent line waits for it, and a waiting one still shows.
    expect(line([sentIn], 'reading')).toBeNull()
    expect(line([clockIn], 'reading')?.tone).toBe('amber')
  })

  it('drops Clock in sent once the person is off the clock, or on it in a later session', () => {
    expect(line([sentIn], { openSessionId: null, lastClosed: { id: 's1', at: at(12, 0) } })).toBeNull()
    expect(line([sentIn], { openSessionId: 's2', lastClosed: { id: 's1', at: at(12, 0) } })).toBeNull()
  })

  it('keeps Clock out sent while the person is off the clock, and drops it once they are back on or a later clock out landed', () => {
    expect(line([sentIn, sentOut], { openSessionId: null, lastClosed: { id: 's1', at: at(12, 0) } })?.text).toBe(`Clock out ${fmt(at(12, 0))} · sent ${fmt(at(12, 0))} ✓`)
    // Its own session still drawn open for a moment.
    expect(line([sentIn, sentOut], { openSessionId: 's1', lastClosed: null })?.tone).toBe('green')
    expect(line([sentIn, sentOut], { openSessionId: 's2', lastClosed: { id: 's1', at: at(12, 0) } })).toBeNull()
    expect(line([sentIn, sentOut], { openSessionId: null, lastClosed: { id: 's2', at: at(14, 30) } })).toBeNull()
  })

  it('never drops a line that is waiting or could not be sent', () => {
    const off = { openSessionId: null, lastClosed: null }
    expect(line([clockIn], off)?.tone).toBe('amber')
    expect(line([markRefused(clockIn, { message: 'No.', code: null })], off)?.tone).toBe('red')
  })

  it('reads the clock from the open session and today’s sessions', () => {
    const iso = (ms: number) => new Date(ms).toISOString()
    expect(clockAsReadOf('s3', [{ id: 's1', clocked_out_at: iso(at(10, 0)) }, { id: 's2', clocked_out_at: iso(at(12, 0)) }, { id: 's3', clocked_out_at: null }])).toEqual({ openSessionId: 's3', lastClosed: { id: 's2', at: at(12, 0) } })
    expect(clockAsReadOf(null, [])).toEqual({ openSessionId: null, lastClosed: null })
  })
})

describe('pendingSession · a clock-in still on the phone, as the clock draws it', () => {
  it('carries the press id under a prefix the clock-out reads back', () => {
    expect(pressSessionId('p-in')).toBe('press:p-in')
    expect(pressIdOfSession('press:p-in')).toBe('p-in')
    expect(pressIdOfSession('a-real-uuid')).toBeNull()
    expect(pressIdOfSession(null)).toBeNull()
  })

  it('draws the pressed moment as the start, with the press’s job and notes', () => {
    const row = pendingOpenSession(clockIn)
    expect(row.id).toBe('press:p-in')
    expect(row.clocked_in_at).toBe(new Date(at(7, 58)).toISOString())
    expect(row.clocked_out_at).toBeNull()
    expect(row.work_date).toBe(DAY)
    expect(row.job_ledger_id).toBe('j1')
    expect(row.notes).toBe('Rough in')
  })
})
