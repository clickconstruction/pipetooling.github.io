/**
 * The Hours line (punch list #504, PR 3): which point a session is measured against, which rows are worth a read,
 * and what a row says: one green word, an amber line with what was said and what came next, or nothing.
 */
import { describe, expect, it } from 'vitest'
import { plainSentence } from '../valuesInPlace'
import { normalizeAddressForGeocodeKey } from '../map/normalizeAddressForGeocode'
import {
  PRESS_LINE_JOINER,
  pressHasOwnPlace,
  pressLine,
  pressLineAddressKeys,
  pressLineAgainst,
  pressLineAwayShort,
  pressLineCallName,
  pressLineIsFor,
  pressLinePieces,
  pressLines,
  type PressLine,
  type PressLineSession,
} from './pressPlaceLine'

// Made-up points and a made-up address. One degree of latitude is about 69 miles.
const JOB_ADDRESS = '100 ZZ Test Way, Testville, NC 27000'
const JOB_KEY = normalizeAddressForGeocodeKey(JOB_ADDRESS)
const job = { lat: 35.0, lng: -76.6 }
const office = { lat: 35.3, lng: -76.9 }
const SETUP = { offLotMiles: 0.25, officeJobId: 'job-office', officePoint: office }
const POINTS = new Map([[JOB_KEY, job]])

function session(over: Partial<PressLineSession> = {}): PressLineSession {
  return {
    id: 's1',
    user_id: 'u-zz-crew',
    job_ledger_id: 'job-1',
    bid_id: null,
    clock_in_lat: 35.001,
    clock_in_lng: -76.6,
    clock_in_location_source: 'gps',
    clock_in_accuracy_m: 20,
    jobs_ledger: { job_address: JOB_ADDRESS },
    bids: null,
    ...over,
  }
}
const away = (over: Partial<PressLineSession> = {}) => session({ clock_in_lat: 35.058, ...over }) // about 4 mi north

const text = (line: PressLine | null) => (line ? pressLinePieces(line).map(plainSentence).join(PRESS_LINE_JOINER) : null)

describe('which point a session is measured against', () => {
  it('is the job’s address, as its saved-point key', () => {
    expect(pressLineAgainst(session(), 'job-office')).toEqual({ kind: 'address', key: JOB_KEY })
  })

  it('is the office for the office job, whatever address its ledger row carries', () => {
    expect(pressLineAgainst(session({ job_ledger_id: 'job-office' }), 'job-office')).toEqual({ kind: 'office' })
  })

  it('is the bid’s address for a session on a bid', () => {
    const onBid = session({ job_ledger_id: null, bid_id: 'bid-1', jobs_ledger: null, bids: { address: JOB_ADDRESS } })
    expect(pressLineAgainst(onBid, null)).toEqual({ kind: 'address', key: JOB_KEY })
  })

  it('is nothing for a press on no job, and for a job with no address', () => {
    expect(pressLineAgainst(session({ job_ledger_id: null, jobs_ledger: null }), null)).toBeNull()
    expect(pressLineAgainst(session({ jobs_ledger: { job_address: '' } }), null)).toBeNull()
    expect(pressLineAgainst(session({ jobs_ledger: null }), null)).toBeNull()
  })
})

describe('which rows are worth a read', () => {
  it('counts only a place the phone read itself', () => {
    expect(pressHasOwnPlace(session())).toBe(true)
    expect(pressHasOwnPlace(session({ clock_in_location_source: 'ip' }))).toBe(false)
    expect(pressHasOwnPlace(session({ clock_in_location_source: null }))).toBe(false)
    expect(pressHasOwnPlace(session({ clock_in_lat: null }))).toBe(false)
  })

  it('asks for each address once, and never for the office job, a guessed place or a press on no job', () => {
    const rows = [
      session({ id: 'a' }),
      session({ id: 'b' }),
      session({ id: 'c', job_ledger_id: 'job-office' }),
      session({ id: 'd', clock_in_location_source: 'ip', jobs_ledger: { job_address: '9 Other Rd, Testville, NC' } }),
      session({ id: 'e', job_ledger_id: null, jobs_ledger: null }),
    ]
    expect(pressLineAddressKeys(rows, 'job-office')).toEqual([JOB_KEY])
  })

  it('is never for the person on their own row, and never for a viewer nobody signed in as', () => {
    expect(pressLineIsFor('u-zz-office', session())).toBe(true)
    expect(pressLineIsFor('u-zz-crew', session())).toBe(false)
    expect(pressLineIsFor(undefined, session())).toBe(false)
  })
})

describe('what a row says', () => {
  it('says on the lot, and nothing more, within the reach', () => {
    expect(pressLine(session(), job, 0.25)).toEqual({ tone: 'on_lot', words: 'on the lot', said: null, next: null })
  })

  it('says how far in amber past the reach, with what the person said', () => {
    const line = pressLine(away({ clock_in_away_answer: 'supply_house' }), job, 0.25)
    expect(line?.tone).toBe('away')
    expect(text(line)).toBe('clocked in 4 mi from the job · said: at the supply house')
  })

  it('leaves the answer out when the person closed the question', () => {
    expect(text(pressLine(away(), job, 0.25))).toBe('clocked in 4 mi from the job')
  })

  it('adds On my way with its time when that came next', () => {
    // Central time in December is six hours behind UTC.
    const line = pressLine(away({ clock_in_away_answer: 'shop', travel_started_at: '2026-12-01T16:42:00Z' }), job, 0.25)
    expect(text(line)).toBe('clocked in 4 mi from the job · said: at the shop · pressed On my way at 10:42 AM')
  })

  it('says when the lot was reached, in place of On my way, once I’m here was pressed there', () => {
    const line = pressLine(
      away({ travel_started_at: '2026-12-01T16:42:00Z', arrived_at: '2026-12-01T16:55:00Z', arrived_lat: 35.001, arrived_lng: -76.6, arrived_location_source: 'gps', arrived_accuracy_m: 15 }),
      job,
      0.25,
    )
    expect(text(line)).toBe('clocked in 4 mi from the job · on the lot at 10:55 AM')
  })

  it('says nothing of an I’m here pressed away from the job, or with a guessed place', () => {
    const stillAway = away({ arrived_at: '2026-12-01T16:55:00Z', arrived_lat: 35.058, arrived_lng: -76.6, arrived_location_source: 'gps', arrived_accuracy_m: 15 })
    expect(text(pressLine(stillAway, job, 0.25))).toBe('clocked in 4 mi from the job')
    const guessed = away({ arrived_at: '2026-12-01T16:55:00Z', arrived_lat: 35.001, arrived_lng: -76.6, arrived_location_source: 'ip' })
    expect(text(pressLine(guessed, job, 0.25))).toBe('clocked in 4 mi from the job')
  })

  it('says place not sure when the phone’s own error is wider than the reach', () => {
    expect(pressLine(away({ clock_in_accuracy_m: 900 }), job, 0.25)).toEqual({ tone: 'quiet', words: 'place not sure', said: null, next: null })
  })

  it('says nothing for a clock in whose error was never kept, a guessed place, or a job with no point', () => {
    expect(pressLine(away({ clock_in_accuracy_m: null }), job, 0.25)).toBeNull()
    expect(pressLine(away({ clock_in_accuracy_m: undefined }), job, 0.25)).toBeNull()
    expect(pressLine(away({ clock_in_location_source: 'ip' }), job, 0.25)).toBeNull()
    expect(pressLine(away(), null, 0.25)).toBeNull()
    expect(pressLine(away(), undefined, 0.25)).toBeNull()
  })

  it('follows the Settings number', () => {
    expect(pressLine(away(), job, 5)?.tone).toBe('on_lot')
    expect(pressLine(session({ clock_in_lat: 35.003 }), job, 0.1)?.tone).toBe('away')
  })
})

describe('the lines of a screen of rows', () => {
  it('keeps a line for each row that says something, by session id', () => {
    const rows = [
      session({ id: 'lot' }),
      away({ id: 'far', clock_in_away_answer: 'on_my_way' }),
      session({ id: 'office-far', job_ledger_id: 'job-office' }),
      session({ id: 'no-point', jobs_ledger: { job_address: '9 Other Rd, Testville, NC' } }),
      session({ id: 'mine', user_id: 'u-zz-office' }),
    ]
    const lines = pressLines(rows, 'u-zz-office', SETUP, POINTS)
    expect([...lines.keys()].sort()).toEqual(['far', 'lot', 'office-far'])
    expect(lines.get('lot')?.tone).toBe('on_lot')
    expect(text(lines.get('far') ?? null)).toBe('clocked in 4 mi from the job · said: on my way')
    // The office job is measured against the office, about 27 miles from this press.
    expect(lines.get('office-far')?.tone).toBe('away')
  })

  it('draws nothing on the office job when the office has no address of its own', () => {
    const rows = [session({ id: 'office', job_ledger_id: 'job-office' })]
    expect(pressLines(rows, 'u-zz-office', { ...SETUP, officePoint: null }, POINTS).size).toBe(0)
  })
})

describe('an amber line in a few words', () => {
  it('reads the distance and away, and nothing for any other line', () => {
    expect(pressLineAwayShort(pressLine(away(), job, 0.25)!)).toBe('4 mi away')
    expect(pressLineAwayShort(pressLine(session(), job, 0.25)!)).toBeNull()
    expect(pressLineAwayShort({ tone: 'quiet', words: 'place not sure', said: null, next: null })).toBeNull()
  })
})

describe('the Call press', () => {
  it('is named for the person', () => {
    expect(pressLineCallName(' ZZ Test Learner ')).toBe('Call ZZ Test Learner')
    expect(pressLineCallName(null)).toBe('Call this person')
  })
})
