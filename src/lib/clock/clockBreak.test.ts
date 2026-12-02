import { describe, expect, it } from 'vitest'
import { appTzWallTimeMs } from '../../utils/dateUtils'
import { plainSentence, sentenceParts } from '../valuesInPlace'
import {
  BACK_TO_WORK_LABEL,
  backToWorkClockIn,
  backToWorkLabel,
  breakClockOut,
  breakElapsed,
  breakInHand,
  breakOffered,
  breakStarted,
  clockBreakStorageKey,
  onBreakLine,
  parseStoredBreak,
  type BreakSession,
} from './clockBreak'

// An invented day, bid and plan.
const noon = appTzWallTimeMs('2026-12-01', 12, 0)
const session: BreakSession = { id: 's-1', work_date: '2026-12-01', notes: '  Takeoff, fixtures and carriers ', job_ledger_id: null, bid_id: 'bid-204' }
const brk = breakStarted(session, noon, ' B204 Maple Clinic ')

describe('breakOffered', () => {
  it('is offered with a session open, to a person who clocks by hand', () => {
    expect(breakOffered({ sessionOpen: true, salaried: false })).toBe(true)
  })

  it('is not offered off the clock, or to a salaried person', () => {
    expect(breakOffered({ sessionOpen: false, salaried: false })).toBe(false)
    expect(breakOffered({ sessionOpen: true, salaried: true })).toBe(false)
  })
})

describe('breakClockOut', () => {
  it('sends the session’s own bid and no words, so the server keeps the session’s own note', () => {
    expect(breakClockOut(session)).toEqual({ jobLedgerId: null, bidId: 'bid-204', notes: '' })
  })

  it('sends the session’s own job', () => {
    expect(breakClockOut({ ...session, job_ledger_id: 'job-9', bid_id: null })).toEqual({ jobLedgerId: 'job-9', bidId: null, notes: '' })
  })
})

describe('breakStarted and backToWorkClockIn', () => {
  it('remembers the session, the moment, the day and what to go back to', () => {
    expect(brk).toEqual({
      sessionId: 's-1',
      startedAtMs: noon,
      day: '2026-12-01',
      jobLedgerId: null,
      bidId: 'bid-204',
      notes: 'Takeoff, fixtures and carriers',
      about: 'B204 Maple Clinic',
    })
  })

  it('goes back to the same bid with the same plan', () => {
    expect(backToWorkClockIn(brk)).toEqual({ jobLedgerId: null, bidId: 'bid-204', notes: 'Takeoff, fixtures and carriers', travel: null })
  })
})

describe('breakInHand', () => {
  it('holds while no session is open on the same day', () => {
    expect(breakInHand(brk, { sessionOpen: false, nowMs: noon + 30 * 60_000 })).toBe(brk)
  })

  it('is over once a session is open again, whoever opened it', () => {
    expect(breakInHand(brk, { sessionOpen: true, nowMs: noon + 30 * 60_000 })).toBeNull()
  })

  it('is over when the company’s day turns over', () => {
    expect(breakInHand(brk, { sessionOpen: false, nowMs: appTzWallTimeMs('2026-12-01', 23, 59) })).toBe(brk)
    expect(breakInHand(brk, { sessionOpen: false, nowMs: appTzWallTimeMs('2026-12-02', 0, 1) })).toBeNull()
  })

  it('is nothing with nothing kept', () => {
    expect(breakInHand(null, { sessionOpen: false, nowMs: noon })).toBeNull()
  })
})

describe('parseStoredBreak', () => {
  it('reads back what was kept', () => {
    expect(parseStoredBreak(JSON.stringify(brk))).toEqual(brk)
  })

  it('reads anything that is not a whole break as none', () => {
    expect(parseStoredBreak(null)).toBeNull()
    expect(parseStoredBreak('')).toBeNull()
    expect(parseStoredBreak('not json')).toBeNull()
    expect(parseStoredBreak('[]')).toBeNull()
    expect(parseStoredBreak(JSON.stringify({ ...brk, sessionId: 7 }))).toBeNull()
    expect(parseStoredBreak(JSON.stringify({ ...brk, startedAtMs: 'noon' }))).toBeNull()
    expect(parseStoredBreak(JSON.stringify({ ...brk, day: undefined }))).toBeNull()
  })

  it('reads a break with no job, bid or words', () => {
    expect(parseStoredBreak(JSON.stringify({ sessionId: 's-2', startedAtMs: noon, day: '2026-12-01' }))).toEqual({
      sessionId: 's-2',
      startedAtMs: noon,
      day: '2026-12-01',
      jobLedgerId: null,
      bidId: null,
      notes: '',
      about: '',
    })
  })

  it('keeps one break a person', () => {
    expect(clockBreakStorageKey('u-1')).toBe('clock_break_u-1')
  })
})

describe('the words', () => {
  it('names the bid on the Back to work press when the bar knows it', () => {
    expect(backToWorkLabel(brk)).toBe('Back to work · B204 Maple Clinic')
    expect(backToWorkLabel({ ...brk, about: '' })).toBe(BACK_TO_WORK_LABEL)
  })

  it('counts a break up from nothing', () => {
    expect(breakElapsed(noon, noon)).toBe('0:00:00')
    expect(breakElapsed(noon, noon + 14 * 60_000 + 5_000)).toBe('0:14:05')
    expect(breakElapsed(noon, noon + 65 * 60_000)).toBe('1:05:00')
    expect(breakElapsed(noon, noon - 5_000)).toBe('0:00:00')
  })

  it('says when the break began and how long it has run, with both values apart', () => {
    const line = onBreakLine(brk, noon + 14 * 60_000)
    expect(plainSentence(line)).toBe('On a break since 12:00 PM · 0:14:00 · not on the clock')
    expect(sentenceParts(line).filter((p) => typeof p !== 'string')).toEqual([
      { kind: 'since', text: '12:00 PM' },
      { kind: 'length', text: '0:14:00' },
    ])
  })
})
