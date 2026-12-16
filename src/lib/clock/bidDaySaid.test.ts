import { describe, expect, it } from 'vitest'
import { quietChoices, quietValue, saidStretchesFromDb, sayLock, sayStretchArgs, SAID_NONE } from './bidDaySaid'

// Every person, bid and time here is made up.
const DAY = '2026-12-08'

describe('saidStretchesFromDb', () => {
  it('reads the rows of a day in order, a bid or no bid', () => {
    const rows = [
      { user_id: 'u1', work_date: DAY, from_at: `${DAY}T18:20:00Z`, to_at: `${DAY}T19:20:00Z`, bid_id: null },
      { user_id: 'u1', work_date: DAY, from_at: `${DAY}T16:05:00Z`, to_at: `${DAY}T17:30:00Z`, bid_id: 'b1' },
    ]
    expect(saidStretchesFromDb(rows)).toEqual([
      { fromMs: Date.parse(`${DAY}T16:05:00Z`), toMs: Date.parse(`${DAY}T17:30:00Z`), bidId: 'b1' },
      { fromMs: Date.parse(`${DAY}T18:20:00Z`), toMs: Date.parse(`${DAY}T19:20:00Z`), bidId: null },
    ])
  })

  it('leaves out a row it cannot read, or one that runs backwards', () => {
    const rows = [
      { user_id: 'u1', work_date: DAY, from_at: 'not a time', to_at: `${DAY}T17:30:00Z`, bid_id: 'b1' },
      { user_id: 'u1', work_date: DAY, from_at: `${DAY}T17:30:00Z`, to_at: `${DAY}T16:05:00Z`, bid_id: 'b1' },
    ]
    expect(saidStretchesFromDb(rows)).toEqual([])
  })
})

describe('sayLock, who may say where a quiet stretch went', () => {
  it('lets the person change their own day, today and seven days back', () => {
    expect(sayLock({ editingSelf: true, workDate: DAY, today: DAY })).toBeNull()
    expect(sayLock({ editingSelf: true, workDate: '2026-12-01', today: DAY })).toBeNull()
  })

  it('holds a day older than seven days, and says how long a day can be changed', () => {
    expect(sayLock({ editingSelf: true, workDate: '2026-11-30', today: DAY })).toBe('A day can be changed for 7 days. This one is older.')
  })

  it('counts the seven days across a month and a year', () => {
    expect(sayLock({ editingSelf: true, workDate: '2026-12-27', today: '2027-01-03' })).toBeNull()
    expect(sayLock({ editingSelf: true, workDate: '2026-12-26', today: '2027-01-03' })).not.toBeNull()
  })

  it('holds another person’s day whatever its date', () => {
    expect(sayLock({ editingSelf: false, workDate: DAY, today: DAY })).toBe('Only the person can say where their own quiet time went.')
  })

  it('holds a day that has not come, and a day it cannot read', () => {
    expect(sayLock({ editingSelf: true, workDate: '2026-12-09', today: DAY })).toBe('This day has not come yet.')
    expect(sayLock({ editingSelf: true, workDate: '', today: DAY })).toBe('This day cannot be changed.')
  })
})

describe('the choice of a quiet stretch', () => {
  it('offers the bids of the day in their order, then time on no bid', () => {
    expect(quietChoices([{ bidId: 'b1', number: 'BP901', name: 'ZZ Test Office' }, { bidId: 'b2', number: 'BP902', name: 'ZZ Test Clinic' }])).toEqual([
      { value: 'b1', label: 'BP901 · ZZ Test Office' },
      { value: 'b2', label: 'BP902 · ZZ Test Clinic' },
      { value: SAID_NONE, label: 'Not on a bid' },
    ])
  })

  it('holds nothing for a stretch the app guessed, and what the person said for one they placed', () => {
    expect(quietValue({ by: 'guess', bidId: 'b1' })).toBe('')
    expect(quietValue({ by: 'guess', bidId: null })).toBe('')
    expect(quietValue({ by: 'said', bidId: 'b1' })).toBe('b1')
    expect(quietValue({ by: 'said', bidId: null })).toBe(SAID_NONE)
  })
})

describe('sayStretchArgs, what the save takes', () => {
  const fromMs = Date.parse(`${DAY}T16:05:00Z`)
  const toMs = Date.parse(`${DAY}T17:30:00Z`)

  it('names the bid, marks no bid, or hands the stretch back to the guess', () => {
    const base = { p_work_date: DAY, p_from: `${DAY}T16:05:00.000Z`, p_to: `${DAY}T17:30:00.000Z` }
    expect(sayStretchArgs({ workDate: DAY, fromMs, toMs, picked: 'b1' })).toEqual({ ...base, p_say: 'bid', p_bid: 'b1' })
    expect(sayStretchArgs({ workDate: DAY, fromMs, toMs, picked: SAID_NONE })).toEqual({ ...base, p_say: 'none', p_bid: null })
    expect(sayStretchArgs({ workDate: DAY, fromMs, toMs, picked: '' })).toEqual({ ...base, p_say: 'guess', p_bid: null })
  })

  it('widens the stretch to whole seconds, so no sliver is left to the guess', () => {
    const args = sayStretchArgs({ workDate: DAY, fromMs: fromMs + 400, toMs: toMs + 0.25, picked: 'b1' })
    expect(args.p_from).toBe(`${DAY}T16:05:00.000Z`)
    expect(args.p_to).toBe(`${DAY}T17:30:01.000Z`)
  })
})
