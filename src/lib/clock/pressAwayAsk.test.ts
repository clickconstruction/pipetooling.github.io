/**
 * The clock-in question's rules (punch list #504, PR 2): who is asked, the four answers and their words, what a
 * phone's accuracy means, and the bus that says a saved clock-in place.
 */
import { describe, expect, it, vi } from 'vitest'
import { plainSentence } from '../valuesInPlace'
import { publishClockInPlace, subscribeClockInPlace } from './clockInPlaceBus'
import { accuracyMetersOf, clockInAsk, PRESS_AWAY_ANSWERS, PRESS_AWAY_LABEL, PRESS_AWAY_WORDS, pressAwayAnswerOf, pressAwaySaidWords } from './pressAwayAsk'

const job = { lat: 35.0, lng: -76.6 }
const supplyHouse = { lat: 35.058, lng: -76.6, source: 'gps' }
const onLot = { lat: 35.001, lng: -76.6, source: 'gps' }
const asked = { jobPoint: job, open: true, answered: false }

describe('who is asked', () => {
  it('asks a person whose clock in was away from the job, with how far', () => {
    const ask = clockInAsk(supplyHouse, asked, 0.25)
    expect(ask?.miles).toBeCloseTo(4, 1)
    expect(plainSentence(ask?.question ?? '')).toBe('You are 4 miles from the job. Where are you?')
  })

  it('asks nobody on the lot', () => {
    expect(clockInAsk(onLot, asked, 0.25)).toBeNull()
  })

  it('asks nobody whose place cannot be held against the job', () => {
    expect(clockInAsk(null, asked, 0.25)).toBeNull()
    expect(clockInAsk({ ...supplyHouse, source: 'ip' }, asked, 0.25)).toBeNull()
    expect(clockInAsk({ ...supplyHouse, accuracyMeters: 3000 }, asked, 0.25)).toBeNull()
    expect(clockInAsk(supplyHouse, { ...asked, jobPoint: null }, 0.25)).toBeNull()
  })

  it('asks nobody twice, nobody already clocked out, and nobody whose session could not be read', () => {
    expect(clockInAsk(supplyHouse, { ...asked, answered: true }, 0.25)).toBeNull()
    expect(clockInAsk(supplyHouse, { ...asked, open: false }, 0.25)).toBeNull()
    expect(clockInAsk(supplyHouse, null, 0.25)).toBeNull()
  })

  it('moves with the Settings number', () => {
    expect(clockInAsk(supplyHouse, asked, 5)).toBeNull()
    expect(clockInAsk(onLot, asked, 0.1)).toBeNull()
    expect(clockInAsk({ lat: 35.003, lng: -76.6, source: 'gps' }, asked, 0.1)).not.toBeNull()
  })
})

describe('the four answers', () => {
  it('are the four the sheet names, in the sheet’s order', () => {
    expect(PRESS_AWAY_ANSWERS.map((a) => PRESS_AWAY_LABEL[a])).toEqual(['At the supply house', 'At the shop', 'On my way', 'Somewhere else'])
  })

  it('reads a stored answer, and a blank or anything else as no answer', () => {
    expect(pressAwayAnswerOf('supply_house')).toBe('supply_house')
    expect(pressAwayAnswerOf('elsewhere')).toBe('elsewhere')
    for (const v of [null, undefined, '', 'Supply_House', 'home', 4, {}]) expect(pressAwayAnswerOf(v), String(v)).toBeNull()
  })

  it('says what the person said inside a line', () => {
    expect(pressAwaySaidWords('supply_house')).toBe('said: at the supply house')
    expect(pressAwaySaidWords('shop')).toBe('said: at the shop')
    expect(pressAwaySaidWords('on_my_way')).toBe('said: on my way')
    expect(pressAwaySaidWords('elsewhere')).toBe('said: somewhere else')
    expect(pressAwaySaidWords(null)).toBeNull()
  })

  it('names the answer in the toast', () => {
    expect(PRESS_AWAY_WORDS.saved('shop')).toBe('Saved. Your clock in says at the shop.')
  })
})

describe('a phone’s accuracy', () => {
  it('is meters from zero up, to the tenth', () => {
    expect(accuracyMetersOf(12.34)).toBe(12.3)
    expect(accuracyMetersOf(0)).toBe(0)
    expect(accuracyMetersOf('65')).toBe(65)
  })

  it('is nothing when the phone said nothing a place can be judged by', () => {
    for (const v of [null, undefined, '', -1, NaN, Infinity, 'near', 20_000_000, {}]) expect(accuracyMetersOf(v), String(v)).toBeNull()
  })
})

describe('the bus', () => {
  it('says a place to each listener until it stops listening', () => {
    const a = vi.fn()
    const b = vi.fn()
    const stopA = subscribeClockInPlace(a)
    const stopB = subscribeClockInPlace(b)
    publishClockInPlace({ sessionId: 's1', ...supplyHouse })
    stopA()
    publishClockInPlace({ sessionId: 's2', ...onLot })
    stopB()
    publishClockInPlace({ sessionId: 's3', ...onLot })
    expect(a).toHaveBeenCalledTimes(1)
    expect(b).toHaveBeenCalledTimes(2)
    expect(b.mock.calls[1]?.[0].sessionId).toBe('s2')
  })

  it('is not stopped by a listener that throws', () => {
    const b = vi.fn()
    const stopA = subscribeClockInPlace(() => {
      throw new Error('boom')
    })
    const stopB = subscribeClockInPlace(b)
    expect(() => publishClockInPlace({ sessionId: 's1', ...supplyHouse })).not.toThrow()
    expect(b).toHaveBeenCalledTimes(1)
    stopA()
    stopB()
  })
})
