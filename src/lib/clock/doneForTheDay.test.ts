import { describe, expect, it } from 'vitest'
import { doneListKeepLabel, doneListKeptToast, doneListLaterWords, doneListStep } from './doneForTheDay'

describe('doneListStep', () => {
  const read = { asked: true, failed: false, read: true, empty: false }

  it('is idle until Done for the day is pressed', () => {
    expect(doneListStep({ ...read, asked: false })).toBe('idle')
  })

  it('reads the day, then draws the list of a day that holds a bid', () => {
    expect(doneListStep({ ...read, read: false, empty: true })).toBe('reading')
    expect(doneListStep(read)).toBe('list')
  })

  // Finding 866: the rule takes no role, so an estimator's empty day opens no window either.
  it('draws nothing for a day with no bid, whoever the person is', () => {
    expect(doneListStep({ ...read, empty: true })).toBe('none')
  })

  it('draws nothing when the day cannot be read, read or not', () => {
    expect(doneListStep({ ...read, failed: true })).toBe('none')
    expect(doneListStep({ asked: true, failed: true, read: false, empty: true })).toBe('none')
  })
})

describe('the words', () => {
  it('names what the press keeps', () => {
    expect(doneListKeepLabel(0)).toBe('Keep my list')
    expect(doneListKeepLabel(1)).toBe('Keep my list · 1 bid')
    expect(doneListKeepLabel(3)).toBe('Keep my list · 3 bids')
  })

  it('says how many were kept', () => {
    expect(doneListKeptToast(1)).toBe('Your list for today is kept: 1 bid.')
    expect(doneListKeptToast(0)).toBe('Your list for today is kept: no bid is on it.')
    expect(doneListKeptToast(2)).toBe('Your list for today is kept: 2 bids.')
  })

  it('points at My time only for a role whose My time draws the list', () => {
    expect(doneListLaterWords('estimator')).toContain('My time')
    expect(doneListLaterWords('helpers')).toBe('')
    expect(doneListLaterWords(null)).toBe('')
  })
})
