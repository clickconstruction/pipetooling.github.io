/**
 * Where a clock press was, against the job (punch list #504, PR 1): on the lot, how far, or cannot tell, the
 * Settings number, and the words.
 */
import { describe, expect, it } from 'vitest'
import { plainSentence, sentenceParts } from '../valuesInPlace'
import {
  OFF_LOT_MILES_DEFAULT,
  OFF_LOT_MILES_HELP,
  OFF_LOT_MILES_KEY,
  OFF_LOT_MILES_MAX,
  OFF_LOT_MILES_MIN,
  offLotMilesLine,
  offLotMilesOf,
  offLotMilesSavedWords,
  offLotMilesTyped,
  pressAgainstJob,
  pressAwayQuestion,
  pressIsAway,
  pressMilesLong,
  pressMilesShort,
  pressPlaceWords,
} from './pressPlace'

// Made-up points. One degree of latitude is about 69 miles, so 0.001 of one is about 365 feet.
const job = { lat: 35.0, lng: -76.6 }
const onLot = { lat: 35.002, lng: -76.6, source: 'gps' } // about 0.14 mi north
const justOff = { lat: 35.005, lng: -76.6, source: 'gps' } // about 0.35 mi north
const supplyHouse = { lat: 35.058, lng: -76.6, source: 'gps' } // about 4 mi north

describe('one press against the job', () => {
  it('is on the lot within a quarter mile of the job’s point', () => {
    expect(pressAgainstJob(onLot, job)).toEqual({ kind: 'on_lot' })
    expect(pressAgainstJob({ ...job, source: 'gps' }, job)).toEqual({ kind: 'on_lot' })
  })

  it('is away past a quarter mile, with the straight line in miles', () => {
    const near = pressAgainstJob(justOff, job)
    expect(near.kind).toBe('away')
    expect(pressIsAway(near) && near.miles).toBeCloseTo(0.345, 2)
    const far = pressAgainstJob(supplyHouse, job)
    expect(pressIsAway(far) && far.miles).toBeCloseTo(4.0, 1)
  })

  it('moves with the Settings number', () => {
    expect(pressAgainstJob(justOff, job, 0.5)).toEqual({ kind: 'on_lot' })
    expect(pressAgainstJob(onLot, job, 0.1).kind).toBe('away')
    expect(pressAgainstJob(supplyHouse, job, 5)).toEqual({ kind: 'on_lot' })
  })

  it('falls back to a quarter mile when the number it is handed is not one', () => {
    expect(pressAgainstJob(justOff, job, Number.NaN).kind).toBe('away')
    expect(pressAgainstJob(justOff, job, 0).kind).toBe('away')
    expect(pressAgainstJob(onLot, job, 99)).toEqual({ kind: 'on_lot' })
  })

  it('says a press kept no place, as an imported or typed row has', () => {
    expect(pressAgainstJob(null, job)).toEqual({ kind: 'no_place' })
    expect(pressAgainstJob(undefined, job)).toEqual({ kind: 'no_place' })
    expect(pressAgainstJob({ lat: Number.NaN, lng: -76.6, source: 'gps' }, job)).toEqual({ kind: 'no_place' })
    expect(pressAgainstJob({ lat: 135, lng: -76.6, source: 'gps' }, job)).toEqual({ kind: 'no_place' })
    expect(pressAgainstJob(null, null)).toEqual({ kind: 'no_place' })
  })

  it('says the job has no point when its address was never looked up', () => {
    expect(pressAgainstJob(supplyHouse, null)).toEqual({ kind: 'no_job_point' })
    expect(pressAgainstJob(supplyHouse, undefined)).toEqual({ kind: 'no_job_point' })
    expect(pressAgainstJob(supplyHouse, { lat: Number.NaN, lng: 0 })).toEqual({ kind: 'no_job_point' })
  })

  it('never measures a place guessed from the network, near or far', () => {
    expect(pressAgainstJob({ ...onLot, source: 'ip' }, job)).toEqual({ kind: 'unsure' })
    expect(pressAgainstJob({ ...supplyHouse, source: 'ip' }, job)).toEqual({ kind: 'unsure' })
    expect(pressAgainstJob({ ...supplyHouse, source: null }, job)).toEqual({ kind: 'unsure' })
    expect(pressAgainstJob({ lat: supplyHouse.lat, lng: supplyHouse.lng }, job)).toEqual({ kind: 'unsure' })
  })

  it('does not hold a place against the job when its own error is wider than the lot’s reach', () => {
    // A quarter mile is about 402 meters.
    expect(pressAgainstJob({ ...supplyHouse, accuracyMeters: 900 }, job)).toEqual({ kind: 'unsure' })
    expect(pressAgainstJob({ ...onLot, accuracyMeters: 900 }, job)).toEqual({ kind: 'unsure' })
    expect(pressAgainstJob({ ...supplyHouse, accuracyMeters: 30 }, job).kind).toBe('away')
    expect(pressAgainstJob({ ...onLot, accuracyMeters: 30 }, job)).toEqual({ kind: 'on_lot' })
    expect(pressAgainstJob({ ...supplyHouse, accuracyMeters: 900 }, job, 1).kind).toBe('away')
    expect(pressAgainstJob({ ...supplyHouse, accuracyMeters: Number.NaN }, job)).toEqual({ kind: 'unsure' })
    expect(pressAgainstJob({ ...supplyHouse, accuracyMeters: -1 }, job)).toEqual({ kind: 'unsure' })
  })

  it('measures a place whose error was not kept, as every press before the column', () => {
    expect(pressAgainstJob({ ...supplyHouse, accuracyMeters: null }, job).kind).toBe('away')
  })

  it('asks only about a press that is away', () => {
    expect(pressIsAway({ kind: 'away', miles: 4 })).toBe(true)
    for (const kind of ['on_lot', 'unsure', 'no_place', 'no_job_point'] as const) expect(pressIsAway({ kind }), kind).toBe(false)
  })
})

describe('the distance, as words', () => {
  it('is short on a row: tenths under a mile, whole miles from there', () => {
    expect(pressMilesShort(0.345)).toBe('0.3 mi')
    expect(pressMilesShort(0.26)).toBe('0.3 mi')
    expect(pressMilesShort(0.04)).toBe('0.1 mi')
    expect(pressMilesShort(0.96)).toBe('1 mi')
    expect(pressMilesShort(1.4)).toBe('1 mi')
    expect(pressMilesShort(4.02)).toBe('4 mi')
    expect(pressMilesShort(1234.5)).toBe('1,235 mi')
    expect(pressMilesShort(Number.NaN)).toBe('')
    expect(pressMilesShort(-2)).toBe('')
  })

  it('is spelled out inside a sentence', () => {
    expect(pressMilesLong(0.345)).toBe('0.3 miles')
    expect(pressMilesLong(0.96)).toBe('1 mile')
    expect(pressMilesLong(1.2)).toBe('1 mile')
    expect(pressMilesLong(4.02)).toBe('4 miles')
    expect(pressMilesLong(Number.POSITIVE_INFINITY)).toBe('')
  })
})

describe('what a row says of its press', () => {
  it('is one green word on the lot', () => {
    expect(pressPlaceWords({ kind: 'on_lot' })).toEqual({ tone: 'on_lot', words: 'on the lot' })
  })

  it('is an amber line away from the job, with the distance marked as a value', () => {
    const line = pressPlaceWords({ kind: 'away', miles: 4.02 })
    expect(line?.tone).toBe('away')
    expect(plainSentence(line?.words ?? '')).toBe('clocked in 4 mi from the job')
    expect(sentenceParts(line?.words ?? '')).toEqual(['clocked in ', { kind: 'miles', text: '4 mi' }, ' from the job'])
  })

  it('says a place is not sure, quietly', () => {
    expect(pressPlaceWords({ kind: 'unsure' })).toEqual({ tone: 'quiet', words: 'place not sure' })
  })

  it('says nothing with no place or no point for the job', () => {
    expect(pressPlaceWords({ kind: 'no_place' })).toBeNull()
    expect(pressPlaceWords({ kind: 'no_job_point' })).toBeNull()
  })

  it('asks the one question of the clock-in sheet', () => {
    expect(plainSentence(pressAwayQuestion(4.02))).toBe('You are 4 miles from the job. Where are you?')
    expect(plainSentence(pressAwayQuestion(0.345))).toBe('You are 0.3 miles from the job. Where are you?')
    expect(sentenceParts(pressAwayQuestion(1))[1]).toEqual({ kind: 'miles', text: '1 mile' })
  })
})

describe('the Settings number', () => {
  it('reads miles in range to the hundredth, as a number or as the text a numeric column comes back as', () => {
    expect(offLotMilesOf(0.25)).toBe(0.25)
    expect(offLotMilesOf('0.50')).toBe(0.5)
    expect(offLotMilesOf('1')).toBe(1)
    expect(offLotMilesOf(OFF_LOT_MILES_MIN)).toBe(0.1)
    expect(offLotMilesOf(OFF_LOT_MILES_MAX)).toBe(5)
    expect(offLotMilesOf(0.3)).toBe(0.3)
  })

  it('reads the default with no row, and for anything that is not a distance in range', () => {
    expect(OFF_LOT_MILES_DEFAULT).toBe(0.25)
    for (const v of [null, undefined, '', ' ', 'near', 0, 0.09, 5.01, -0.25, 0.255, '0.255', NaN, Infinity, true, {}, []]) expect(offLotMilesOf(v), String(v)).toBe(0.25)
  })

  it('names its row', () => {
    expect(OFF_LOT_MILES_KEY).toBe('clock_off_lot_miles_v1')
  })

  it('takes what a person typed when it is miles in range with at most two decimals', () => {
    expect(offLotMilesTyped('0.25')).toBe(0.25)
    expect(offLotMilesTyped(' .5 ')).toBe(0.5)
    expect(offLotMilesTyped('2')).toBe(2)
    for (const t of ['', ' ', '0.05', '5.5', '0.255', '1e0', '-1', 'near', '1 mile', '1.']) expect(offLotMilesTyped(t), t).toBeNull()
  })

  it('says the distance on the folded card and in the toast, and the range in the help', () => {
    expect(offLotMilesLine(0.25)).toBe('0.25 miles from the job')
    expect(offLotMilesLine(1)).toBe('1 mile from the job')
    expect(offLotMilesSavedWords(0.5)).toBe('Saved. A clock in more than 0.5 miles from the job is away from the job.')
    expect(OFF_LOT_MILES_HELP).toContain('Pick 0.1 to 5.')
  })
})
