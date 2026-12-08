import { describe, expect, it } from 'vitest'
import type { BidDayPayload } from '../clock/bidDay'
import { bidsSoFar, JOB_MODE_BIDS_NO_JOB, jobModeBidsAsked, jobModeBidsHeader, jobModeBidsKeepLabel, jobModeBidsKeptToast, jobModeBidsNeedsOffice } from './jobModeBids'

// A made-up day, 2026-11-25 in the company's zone: clocked in at 7:00 (13:00 UTC), read at 15:00 (21:00 UTC).
const B412 = 'b412'
const B398 = 'b398'
const B420 = 'b420'
const OFFICE = 'job-office'
const at = (hhmm: string) => `2026-11-25T${hhmm}:00+00:00`
const payload = (over: Partial<BidDayPayload> = {}): BidDayPayload => ({
  day: '2026-11-25',
  from: '2026-11-25T06:00:00+00:00',
  to: '2026-11-26T06:00:00+00:00',
  now: at('21:00'),
  changes: [],
  beats: [],
  kept: [],
  sessions: [{ in: at('13:00'), out: null }],
  bids: [],
  ...over,
})
const changed = (bidId: string, hhmm: string) => ({ bid_id: bidId, at: at(hhmm), own: 2, app: 0, tables: ['bid_pricing_assignments'] })
const beat = (bidId: string, hhmm: string, seconds = 300) => ({ bid_id: bidId, tab: 'pricing', at: at(hhmm), seconds })

describe('jobModeBidsAsked', () => {
  const on = { role: 'estimator', sessionId: 's1', onBid: false, jobId: OFFICE, officeJobId: OFFICE }

  it('reads the day on the office job and on no job, with the clock running', () => {
    expect(jobModeBidsAsked(on)).toBe(true)
    expect(jobModeBidsAsked({ ...on, jobId: null, officeJobId: undefined })).toBe(true)
  })

  it('reads nothing with no clock running, on a bid, or on a job in the field', () => {
    expect(jobModeBidsAsked({ ...on, sessionId: null })).toBe(false)
    expect(jobModeBidsAsked({ ...on, onBid: true, jobId: null })).toBe(false)
    expect(jobModeBidsAsked({ ...on, jobId: 'job-field' })).toBe(false)
  })

  it('waits for the office job’s id, and reads nothing when there is none', () => {
    expect(jobModeBidsAsked({ ...on, officeJobId: undefined })).toBe(false)
    expect(jobModeBidsAsked({ ...on, officeJobId: null })).toBe(false)
  })

  it('reads nothing for a role that does not work on bids', () => {
    expect(jobModeBidsAsked({ ...on, role: 'helpers' })).toBe(false)
    expect(jobModeBidsAsked({ ...on, role: null })).toBe(false)
  })

  it('reads the office job’s id only for a session on some job', () => {
    expect(jobModeBidsNeedsOffice(on)).toBe(true)
    expect(jobModeBidsNeedsOffice({ ...on, jobId: null })).toBe(false)
    expect(jobModeBidsNeedsOffice({ ...on, onBid: true })).toBe(false)
    expect(jobModeBidsNeedsOffice({ ...on, role: 'helpers' })).toBe(false)
    expect(jobModeBidsNeedsOffice({ ...on, sessionId: null })).toBe(false)
  })
})

describe('bidsSoFar', () => {
  it('is nothing with no read and on a day with no bid', () => {
    expect(bidsSoFar(null)).toBe(0)
    expect(bidsSoFar(payload())).toBe(0)
  })

  it('counts the bids the person changed, and not one that was only opened', () => {
    const day = payload({
      changes: [changed(B412, '14:00'), changed(B398, '15:00')],
      beats: [beat(B412, '14:00'), beat(B398, '15:00'), beat(B420, '16:00')],
    })
    expect(bidsSoFar(day)).toBe(2)
  })

  it('lets a kept list win: a bid taken off is not counted, and one ticked on or added by hand is', () => {
    const day = payload({
      changes: [changed(B412, '14:00'), changed(B398, '15:00')],
      beats: [beat(B412, '14:00'), beat(B398, '15:00'), beat(B420, '16:00')],
      kept: [
        { bid_id: B412, state: 'off', source: 'app' },
        { bid_id: B420, state: 'kept', source: 'app' },
        { bid_id: 'b500', state: 'kept', source: 'person' },
      ],
    })
    // B398 as read, B420 ticked on, b500 added by hand. B412 was taken off.
    expect(bidsSoFar(day)).toBe(3)
  })
})

describe('jobModeBidsHeader', () => {
  it('says the count where the job’s name was and the job under it', () => {
    expect(jobModeBidsHeader({ asked: true, bids: 3, jobLabel: 'JP000 · Office' })).toEqual({
      title: 'Bids · 3',
      under: 'On JP000 · Office',
      pressLabel: 'Bids · 3. Open your bids today.',
    })
  })

  it('says so on a session with no job', () => {
    expect(jobModeBidsHeader({ asked: true, bids: 1, jobLabel: null })?.under).toBe(JOB_MODE_BIDS_NO_JOB)
  })

  it('leaves the job’s own words when not asked, not read yet, or with no bid yet', () => {
    expect(jobModeBidsHeader({ asked: false, bids: 3, jobLabel: 'JP000 · Office' })).toBeNull()
    expect(jobModeBidsHeader({ asked: true, bids: null, jobLabel: 'JP000 · Office' })).toBeNull()
    expect(jobModeBidsHeader({ asked: true, bids: 0, jobLabel: 'JP000 · Office' })).toBeNull()
  })
})

describe('the window’s words', () => {
  it('names what the press keeps and what was kept', () => {
    expect(jobModeBidsKeepLabel(0)).toBe('Keep my list')
    expect(jobModeBidsKeepLabel(2)).toBe('Keep my list · 2 bids')
    expect(jobModeBidsKeptToast(1)).toBe('Your list for today is kept: 1 bid.')
    expect(jobModeBidsKeptToast(0)).toBe('Your list for today is kept: no bid is on it.')
    expect(jobModeBidsKeptToast(4)).toBe('Your list for today is kept: 4 bids.')
  })
})
