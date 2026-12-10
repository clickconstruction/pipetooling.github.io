/**
 * Where the app knows I was (punch list #504, PR 4): each of a person's own clock presses says the place it
 * kept, or that it kept none. Every name and place here is made up.
 */
import { describe, expect, it } from 'vitest'
import { normalizeAddressForGeocodeKey } from '../map/normalizeAddressForGeocode'
import { plainSentence } from '../valuesInPlace'
import { formatDenverTimeOnly } from '../../utils/dateUtils'
import {
  MY_PLACES_FIRST_DAYS,
  MY_PLACES_RULE,
  myPlaceAddressKeys,
  myPlaceDays,
  myPlaceEntries,
  myPlacesFromYmd,
  myPlacesMoreLabel,
  myPlacesReachTheStart,
  myPlacesStartWords,
  myPlacesSummary,
  type MyPlaceSession,
} from './myPlaces'

const ADDRESS = '100 ZZ Test Way, Testville, TX 78000'
const KEY = normalizeAddressForGeocodeKey(ADDRESS)
const JOB = { lat: 29.88, lng: -97.94 }
const SETUP = { offLotMiles: 0.25, officeJobId: 'office-job', officePoint: { lat: 30.1, lng: -97.8 } }
const POINTS = new Map([[KEY, JOB]])

function session(over: Partial<MyPlaceSession> = {}): MyPlaceSession {
  return {
    id: 's1',
    user_id: 'me',
    work_date: '2026-12-09',
    clocked_in_at: '2026-12-09T13:10:00Z',
    clocked_out_at: null,
    job_ledger_id: 'j1',
    bid_id: null,
    clock_in_lat: 29.8801,
    clock_in_lng: -97.94,
    clock_in_location_source: 'gps',
    clock_in_accuracy_m: 20,
    clock_in_away_answer: null,
    clock_out_lat: null,
    clock_out_lng: null,
    clock_out_location_source: null,
    travel_started_at: null,
    arrived_at: null,
    arrived_lat: null,
    arrived_lng: null,
    arrived_location_source: null,
    arrived_accuracy_m: null,
    jobs_ledger: { job_name: 'ZZ Test Lofts', job_address: ADDRESS },
    bids: null,
    ...over,
  }
}
const words = (s: MyPlaceSession) => myPlaceEntries(s, SETUP, POINTS).map((e) => `${e.press}: ${plainSentence(e.words)}`)

describe('a clock in', () => {
  it('on the lot says so, with the job', () => {
    const [e] = myPlaceEntries(session(), SETUP, POINTS)
    expect(plainSentence(e!.words)).toBe('clocked in on the lot at ZZ Test Lofts')
    expect(e!.place).toEqual({ lat: 29.8801, lng: -97.94 })
    expect(e!.said).toBeNull()
    expect(e!.time).toBe(formatDenverTimeOnly(Date.parse('2026-12-09T13:10:00Z')))
  })

  it('away from the job says how far, and what the person answered', () => {
    const [e] = myPlaceEntries(session({ clock_in_lat: 29.938, clock_in_away_answer: 'supply_house' }), SETUP, POINTS)
    expect(plainSentence(e!.words)).toBe('clocked in 4 mi from ZZ Test Lofts')
    expect(e!.said).toBe('you said: at the supply house')
  })

  it('away with the question closed carries no answer', () => {
    expect(myPlaceEntries(session({ clock_in_lat: 29.938 }), SETUP, POINTS)[0]!.said).toBeNull()
  })

  it('reads what the approvers read: with no kept accuracy it is not measured, and says only that a place was kept', () => {
    expect(words(session({ clock_in_lat: 29.938, clock_in_accuracy_m: null }))).toEqual(['clock_in: clocked in, place kept from the phone'])
  })

  it('a place guessed from the network is called rough, and never measured', () => {
    expect(words(session({ clock_in_location_source: 'ip' }))).toEqual(['clock_in: clocked in, a rough place kept, guessed from the network'])
  })

  it('with no place says none was kept', () => {
    const [e] = myPlaceEntries(session({ clock_in_lat: null, clock_in_lng: null, clock_in_location_source: null }), SETUP, POINTS)
    expect(plainSentence(e!.words)).toBe('clocked in, no place kept')
    expect(e!.place).toBeNull()
  })

  it('on a job with no saved point, or on no job, is not measured', () => {
    expect(words(session({ jobs_ledger: { job_name: 'ZZ Test Barn', job_address: '9 Nowhere Rd, Testville, TX' } }))).toEqual(['clock_in: clocked in, place kept from the phone'])
    expect(words(session({ job_ledger_id: null, jobs_ledger: null }))).toEqual(['clock_in: clocked in, place kept from the phone'])
  })

  it('on the office job is measured against the office', () => {
    expect(words(session({ job_ledger_id: 'office-job', clock_in_lat: 30.1001, clock_in_lng: -97.8, jobs_ledger: { job_name: 'Office', job_address: null } }))).toEqual([
      'clock_in: clocked in on the lot at the office',
    ])
  })

  it('on a bid is measured against the bid’s address, by its project name', () => {
    expect(words(session({ job_ledger_id: null, jobs_ledger: null, bid_id: 'b1', bids: { project_name: 'ZZ Test Tower', address: ADDRESS } }))).toEqual([
      'clock_in: clocked in on the lot at ZZ Test Tower',
    ])
  })
})

describe('the other presses', () => {
  it('On my way keeps a time and no place', () => {
    const entries = myPlaceEntries(session({ travel_started_at: '2026-12-09T16:42:00Z' }), SETUP, POINTS)
    const way = entries.find((e) => e.press === 'on_my_way')!
    expect(plainSentence(way.words)).toBe('pressed On my way, a time and no place')
    expect(way.place).toBeNull()
  })

  it('I’m here on the lot says so, anywhere else only that a place was kept, and with no place that none was', () => {
    const at = { arrived_at: '2026-12-09T17:00:00Z' }
    expect(words(session({ ...at, arrived_lat: 29.8801, arrived_lng: -97.94, arrived_location_source: 'gps', arrived_accuracy_m: 15 }))[1]).toBe('arrived: pressed I’m here on the lot at ZZ Test Lofts')
    expect(words(session({ ...at, arrived_lat: 29.95, arrived_lng: -97.94, arrived_location_source: 'gps', arrived_accuracy_m: 15 }))[1]).toBe('arrived: pressed I’m here, place kept from the phone')
    expect(words(session(at))[1]).toBe('arrived: pressed I’m here, no place kept')
  })

  it('clock out is never measured: it says only what it kept', () => {
    const out = { clocked_out_at: '2026-12-09T22:00:00Z' }
    expect(words(session({ ...out, clock_out_lat: 29.95, clock_out_lng: -97.94, clock_out_location_source: 'gps' }))[1]).toBe('clock_out: clocked out, place kept from the phone')
    expect(words(session({ ...out, clock_out_lat: 29.95, clock_out_lng: -97.94, clock_out_location_source: 'ip' }))[1]).toBe('clock_out: clocked out, a rough place kept, guessed from the network')
    expect(words(session(out))[1]).toBe('clock_out: clocked out, no place kept')
  })

  it('lists a session’s presses in the order they were made', () => {
    const s = session({ travel_started_at: '2026-12-09T16:42:00Z', arrived_at: '2026-12-09T17:00:00Z', clocked_out_at: '2026-12-09T22:00:00Z' })
    expect(myPlaceEntries(s, SETUP, POINTS).map((e) => e.press)).toEqual(['clock_in', 'on_my_way', 'arrived', 'clock_out'])
  })
})

describe('the days', () => {
  const sessions = [
    session({ id: 'a', work_date: '2026-12-08', clocked_in_at: '2026-12-08T13:00:00Z', clocked_out_at: '2026-12-08T21:00:00Z' }),
    session({ id: 'c', work_date: '2026-12-10', clocked_in_at: '2026-12-10T19:00:00Z' }),
    session({ id: 'b', work_date: '2026-12-10', clocked_in_at: '2026-12-10T13:00:00Z', clock_in_lat: null, clock_in_lng: null, clock_in_location_source: null }),
  ]
  const days = myPlaceDays(sessions, SETUP, POINTS, '2026-12-10')

  it('are newest first, today named, each with its presses in order', () => {
    expect(days.map((d) => d.ymd)).toEqual(['2026-12-10', '2026-12-08'])
    expect(days[0]!.label).toBe('Today')
    expect(days[0]!.entries.map((e) => e.key)).toEqual(['b:clock_in', 'c:clock_in'])
    expect(days[1]!.entries.map((e) => e.key)).toEqual(['a:clock_in', 'a:clock_out'])
  })

  it('count places, not presses', () => {
    // Four presses: two kept a place (a's and c's clock in), two kept none.
    expect(plainSentence(myPlacesSummary(days, 14))).toBe('2 places kept in the last 14 days, each from a press of yours.')
    expect(plainSentence(myPlacesSummary(days.slice(1), 14))).toBe('1 place kept in the last 14 days, each from a press of yours.')
    expect(plainSentence(myPlacesSummary([], 44))).toBe('0 places kept in the last 44 days.')
  })

  it('ask for each address once, and never for the office job', () => {
    expect(myPlaceAddressKeys(sessions, 'office-job')).toEqual([KEY])
    expect(myPlaceAddressKeys([session({ job_ledger_id: 'office-job' })], 'office-job')).toEqual([])
  })
})

describe('the window', () => {
  it('starts 14 days back, today included', () => {
    expect(MY_PLACES_FIRST_DAYS).toBe(14)
    expect(myPlacesFromYmd('2026-12-10', 14)).toBe('2026-11-27')
    expect(myPlacesFromYmd('2026-12-10', 1)).toBe('2026-12-10')
  })

  it('offers earlier days until it reaches the first press, then says so', () => {
    expect(myPlacesMoreLabel()).toBe('Show 30 earlier days')
    expect(myPlacesReachTheStart('2026-11-27', '2026-03-02')).toBe(false)
    expect(myPlacesReachTheStart('2026-02-25', '2026-03-02')).toBe(true)
    expect(myPlacesReachTheStart('2026-11-27', null)).toBe(true)
    expect(plainSentence(myPlacesStartWords('2026-03-02'))).toMatch(/^That is every clock press since .*Mar 2.*\.$/)
    expect(myPlacesStartWords(null)).toBe('You have no clock press yet.')
  })

  it('says the rule in plain words', () => {
    expect(MY_PLACES_RULE).toBe('A place is kept only when you press. Nobody is followed between presses.')
  })
})
