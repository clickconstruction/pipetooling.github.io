import { describe, expect, it } from 'vitest'
import { plainSentence, sentenceParts } from '../valuesInPlace'
import { deliveryRow, type DeliveryLoad } from './deliveriesByDay'
import {
  MISSING_MAX,
  arrivalKeptNote,
  arrivalKeptWords,
  arriveArgs,
  jobLoadOfDelivery,
  jobLoadShortWords,
  jobLoadWords,
  jobLoadsAreStale,
  jobLoadsFromRows,
  missingClean,
  withArrivals,
  JOB_LOADS_STALE_MS,
  type ArrivalRowLite,
  type JobLoad,
} from './deliveryArrival'

/** The mock-up's day: Tue Dec 8 2026. Every name and place is made up. */
const TODAY = '2026-12-08'
const plain = (s: string) => plainSentence(s)

function load(over: Partial<DeliveryLoad> & { id: string }): DeliveryLoad {
  return { source: 'wait', title: 'Cast iron, level 2', job: 'Cedar Hollow Lofts', jobId: 'job-cedar', projectId: 'proj-cedar', lineIds: [], from: 'Larkspur Supply', orderedOn: '2026-12-01', expectedOn: TODAY, shippedOn: null, arrival: null, holds: [], rep: null, ...over }
}

function arrival(over: Partial<ArrivalRowLite> & { id: string }): ArrivalRowLite {
  return { source: 'wait', wait_id: null, line_ids: [], arrived_at: '2026-12-08T15:15:00Z', arrived_on: TODAY, answer: 'all', missing: null, by_name: 'Ana Reyes', ...over }
}

describe('the function’s rows as loads', () => {
  it('reads a wait and an order, in the function’s order', () => {
    const loads = jobLoadsFromRows([
      { source: 'wait', wait_id: 'w-1', line_ids: [], project_id: 'p-1', title: 'Cast iron, level 2', from: 'Larkspur Supply', expected_on: '2026-12-07', short: null },
      { source: 'order', wait_id: null, line_ids: ['l-2', 'l-3'], project_id: null, title: 'Copper, 3/4 in. and 1 more', from: null, expected_on: TODAY, short: { missing: '2 boxes', at: '2026-12-08T17:40:00Z', by: 'Ana Reyes' } },
    ])
    expect(loads).toEqual<JobLoad[]>([
      { key: 'wait:w-1', source: 'wait', waitId: 'w-1', lineIds: [], title: 'Cast iron, level 2', from: 'Larkspur Supply', expectedOn: '2026-12-07', short: null },
      { key: 'order:l-2,l-3', source: 'order', waitId: null, lineIds: ['l-2', 'l-3'], title: 'Copper, 3/4 in. and 1 more', from: '', expectedOn: TODAY, short: { missing: '2 boxes', at: '2026-12-08T17:40:00Z', by: 'Ana Reyes' } },
    ])
  })

  it('leaves out what is not a whole load, and answers none for anything but a list', () => {
    expect(jobLoadsFromRows([{ source: 'wait', wait_id: null }, { source: 'order', line_ids: [] }, { source: 'truck', wait_id: 'w-9' }, null, 'x'])).toEqual([])
    expect(jobLoadsFromRows(null)).toEqual([])
    expect(jobLoadsFromRows({ source: 'wait', wait_id: 'w-1' })).toEqual([])
  })

  it('a load with no name still has one to press on', () => {
    expect(jobLoadsFromRows([{ source: 'wait', wait_id: 'w-1', title: '  ' }])[0]?.title).toBe('A delivery')
  })
})

describe('a load of the Deliveries tab as the sheet’s load', () => {
  it('a wait names its row, and an order its lines', () => {
    expect(jobLoadOfDelivery(load({ id: 'wait:w-iron' }))).toMatchObject({ key: 'wait:w-iron', source: 'wait', waitId: 'w-iron', lineIds: [] })
    expect(jobLoadOfDelivery(load({ id: 'order:l-1', source: 'order', lineIds: ['l-1', 'l-2'] }))).toMatchObject({ key: 'order:l-1', source: 'order', waitId: null, lineIds: ['l-1', 'l-2'] })
  })

  it('carries the press that said some is missing', () => {
    const made = jobLoadOfDelivery(load({ id: 'wait:w-iron', short: { on: TODAY, at: '2026-12-08T17:40:00Z', answer: 'short', missing: '2 boxes', by: 'Ana Reyes' } }))
    expect(made?.short).toEqual({ missing: '2 boxes', at: '2026-12-08T17:40:00Z', by: 'Ana Reyes' })
  })

  it('nothing to press on: a load that is in, one with no job, one that names no row', () => {
    expect(jobLoadOfDelivery(load({ id: 'wait:w-iron', arrival: { on: TODAY, at: null, answer: null, missing: null } }))).toBeNull()
    expect(jobLoadOfDelivery(load({ id: 'wait:w-iron', jobId: null }))).toBeNull()
    expect(jobLoadOfDelivery(load({ id: 'order:l-1', source: 'order', lineIds: [] }))).toBeNull()
  })
})

describe('the words on the sheet', () => {
  it('says who brings it and when it was due', () => {
    expect(plain(jobLoadWords({ from: 'Larkspur Supply', expectedOn: TODAY }, TODAY))).toBe('from Larkspur Supply · due today')
    expect(plain(jobLoadWords({ from: '', expectedOn: '2026-12-04' }, TODAY))).toBe('was due Dec 4')
    expect(plain(jobLoadWords({ from: 'Larkspur Supply', expectedOn: '2026-12-10' }, TODAY))).toBe('from Larkspur Supply · due Dec 10')
    expect(jobLoadWords({ from: ' ', expectedOn: null }, TODAY)).toBe('')
  })

  it('marks the supplier and the day as values', () => {
    expect(sentenceParts(jobLoadWords({ from: 'Larkspur Supply', expectedOn: '2026-12-04' }, TODAY)).filter((p) => typeof p !== 'string')).toEqual([
      { kind: 'from', text: 'Larkspur Supply' },
      { kind: 'day', text: 'Dec 4' },
    ])
  })

  it('a load already called short says when, who and what', () => {
    expect(plain(jobLoadShortWords({ missing: '2 boxes', at: '2026-12-08T17:40:00Z', by: 'Ana Reyes' }, TODAY))).toBe('It came short 11:40 am. Ana Reyes said what is missing: 2 boxes.')
    expect(plain(jobLoadShortWords({ missing: null, at: '2026-12-07T17:40:00Z', by: null }, TODAY))).toBe('It came short Dec 7. Someone on site said some is missing.')
    expect(plain(jobLoadShortWords({ missing: null, at: null, by: 'Ana Reyes' }, TODAY))).toBe('It came short. Ana Reyes said some is missing.')
  })

  it('a kept press says its hour and what it did', () => {
    expect(plain(arrivalKeptWords('all', '9:15 am', null))).toBe('In 9:15 am · all of it')
    expect(plain(arrivalKeptWords('short', '11:40 am', '2 boxes'))).toBe('Kept 11:40 am · short 2 boxes')
    expect(plain(arrivalKeptWords('short', '', null))).toBe('Kept · some is missing')
    // Finding 1096: freed work is named only where the load held some, and never claimed where the read does not say.
    expect(arrivalKeptNote('all', true)).toBe('The work it held is free to start.')
    expect(arrivalKeptNote('all', false)).toBe('It is marked in. No work was waiting on it.')
    expect(arrivalKeptNote('all')).toBe('It is marked in. Any work it held is free to start.')
    expect(jobLoadOfDelivery(load({ id: 'order:l-1', source: 'order', lineIds: ['l-1'] }))?.holdsWork).toBe(false)
    expect(jobLoadOfDelivery(load({ id: 'wait:w-iron', holds: [{ name: 'Rough-in', start: '2026-12-09' }] }))?.holdsWork).toBe(true)
    expect(arrivalKeptNote('short')).toContain('stays on the list')
  })
})

describe('what the press sends', () => {
  const wait: Pick<JobLoad, 'source' | 'waitId' | 'lineIds'> = { source: 'wait', waitId: 'w-1', lineIds: [] }
  const order: Pick<JobLoad, 'source' | 'waitId' | 'lineIds'> = { source: 'order', waitId: null, lineIds: ['l-2', 'l-3'] }

  it('a wait names its row and no lines, with the place', () => {
    expect(arriveArgs({ jobId: 'job-1', load: wait, answer: 'all', fix: { lat: 30.2, lng: -97.7, accuracyM: 12 } })).toEqual({ p_job_id: 'job-1', p_source: 'wait', p_wait_id: 'w-1', p_line_ids: [], p_answer: 'all', p_missing: null, p_lat: 30.2, p_lng: -97.7, p_accuracy_m: 12 })
  })

  it('an order names its lines and no wait', () => {
    expect(arriveArgs({ jobId: 'job-1', load: order, answer: 'short', missing: '  2 boxes of elbows ' })).toEqual({ p_job_id: 'job-1', p_source: 'order', p_wait_id: null, p_line_ids: ['l-2', 'l-3'], p_answer: 'short', p_missing: '2 boxes of elbows', p_lat: null, p_lng: null, p_accuracy_m: null })
  })

  it('all of it is here sends no words for what is missing', () => {
    expect(arriveArgs({ jobId: 'job-1', load: wait, answer: 'all', missing: '2 boxes' }).p_missing).toBeNull()
  })

  it('a place that is not a whole one is sent as no place, and a bad reach as no reach', () => {
    expect(arriveArgs({ jobId: 'job-1', load: wait, answer: 'all', fix: { lat: Number.NaN, lng: -97.7, accuracyM: 5 } })).toMatchObject({ p_lat: null, p_lng: null, p_accuracy_m: null })
    expect(arriveArgs({ jobId: 'job-1', load: wait, answer: 'all', fix: { lat: 30.2, lng: -97.7, accuracyM: -1 } })).toMatchObject({ p_lat: 30.2, p_lng: -97.7, p_accuracy_m: null })
    expect(arriveArgs({ jobId: 'job-1', load: wait, answer: 'all', fix: { lat: 30.2, lng: -97.7, accuracyM: null } }).p_accuracy_m).toBeNull()
  })

  it('what is missing is trimmed, kept to the database’s length, and nothing when blank', () => {
    expect(missingClean('  2 boxes ')).toBe('2 boxes')
    expect(missingClean('   ')).toBeNull()
    expect(missingClean(null)).toBeNull()
    expect(missingClean('x'.repeat(MISSING_MAX + 40))).toHaveLength(MISSING_MAX)
  })
})

describe('the card’s read grows stale', () => {
  it('is read again after five minutes, and when it was never read', () => {
    expect(jobLoadsAreStale(null, 1000)).toBe(true)
    expect(jobLoadsAreStale(1000, 1000 + JOB_LOADS_STALE_MS - 1)).toBe(false)
    expect(jobLoadsAreStale(1000, 1000 + JOB_LOADS_STALE_MS)).toBe(true)
  })
})

describe('the arrivals laid onto the tab’s loads', () => {
  it('a load that is in takes the hour and the name of the press that said all of it is here', () => {
    const [made] = withArrivals([load({ id: 'wait:w-iron', arrival: { on: TODAY, at: null, answer: null, missing: null } })], [arrival({ id: 'a-1', wait_id: 'w-iron' })])
    expect(made?.arrival).toEqual({ on: TODAY, at: '2026-12-08T15:15:00Z', answer: 'all', missing: null, by: 'Ana Reyes' })
    const row = deliveryRow(made as DeliveryLoad, TODAY)
    expect(plain(row?.status ?? '')).toBe('In 9:15 am · all of it')
    expect(plain(row?.detail ?? '')).toBe('Cedar Hollow Lofts · taken in by Ana Reyes')
  })

  it('a load the office marked in itself keeps its day and no hour', () => {
    const before = load({ id: 'wait:w-iron', arrival: { on: TODAY, at: null, answer: null, missing: null } })
    expect(withArrivals([before], [arrival({ id: 'a-1', wait_id: 'w-other' })])[0]).toBe(before)
    // A press of an earlier day is not this arrival's: the office put the load back and marked it in again.
    expect(withArrivals([before], [arrival({ id: 'a-1', wait_id: 'w-iron', arrived_on: '2026-12-07', arrived_at: '2026-12-07T15:00:00Z' })])[0]).toBe(before)
  })

  it('a load not in whose newest press said some is missing carries it, and its row says who and what', () => {
    const [made] = withArrivals(
      [load({ id: 'order:l-1', source: 'order', projectId: null, lineIds: ['l-1', 'l-2'], title: 'Copper, 3/4 in.', job: '9002 · Tamarack Court' })],
      [arrival({ id: 'a-1', source: 'order', line_ids: ['l-2', 'l-9'], answer: 'short', missing: ' 2 boxes ', arrived_at: '2026-12-08T17:40:00Z' })],
    )
    expect(made?.arrival).toBeNull()
    expect(made?.short).toEqual({ on: TODAY, at: '2026-12-08T17:40:00Z', answer: 'short', missing: '2 boxes', by: 'Ana Reyes' })
    const row = deliveryRow(made as DeliveryLoad, TODAY)
    expect(row?.standing).toBe('due')
    expect(plain(row?.status ?? '')).toBe('due today · came short 11:40 am')
    expect(plain(row?.detail ?? '')).toBe('9002 · Tamarack Court · Ana Reyes said what is missing: 2 boxes')
  })

  it('the newest press decides: all of it after a short one is no longer short', () => {
    const before = load({ id: 'wait:w-iron' })
    const presses = [arrival({ id: 'a-1', wait_id: 'w-iron', answer: 'short', arrived_at: '2026-12-08T15:00:00Z' }), arrival({ id: 'a-2', wait_id: 'w-iron', answer: 'all', arrived_at: '2026-12-08T16:00:00Z' })]
    expect(withArrivals([before], presses)[0]).toBe(before)
    expect(withArrivals([before], [presses[0] as ArrivalRowLite])[0]?.short?.answer).toBe('short')
  })

  it('an order’s press is never a wait’s, and no arrivals leaves the loads as they were', () => {
    const before = load({ id: 'wait:w-iron' })
    expect(withArrivals([before], [arrival({ id: 'a-1', source: 'order', wait_id: null, line_ids: ['w-iron'], answer: 'short' })])[0]).toBe(before)
    expect(withArrivals([before], [])).toEqual([before])
  })

  it('a late load called short keeps its place under Needs a call, and names the day it came short', () => {
    const [made] = withArrivals(
      [load({ id: 'wait:w-iron', expectedOn: '2026-12-04', holds: [{ name: 'Rough-in, level 2', start: '2026-12-09' }] })],
      [arrival({ id: 'a-1', wait_id: 'w-iron', answer: 'short', missing: null, by_name: '', arrived_on: '2026-12-07', arrived_at: '2026-12-07T20:05:00Z' })],
    )
    const row = deliveryRow(made as DeliveryLoad, TODAY)
    expect(row?.standing).toBe('call')
    expect(plain(row?.status ?? '')).toBe('due Dec 4 · came short Dec 7')
    expect(plain(row?.detail ?? '')).toBe('Cedar Hollow Lofts · Rough-in, level 2 starts tomorrow and cannot without it · Someone on site said some is missing')
  })
})
