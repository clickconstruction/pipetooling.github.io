import { describe, expect, it } from 'vitest'
import { plainSentence } from '../valuesInPlace'
import type { RunRow } from './researchNote'
import { COULD_NOT_FIND_LABEL, NOTE_CHIP_HEAD, couldNotFindWords, noteChipWords, noteIdsToAsk, notesAsked, runLine } from './researchNoteWords'

// Every count and time here is made up. 12:12 UTC on 2026-12-07 is 6:12 AM in the company's zone.
const run = (over: Partial<RunRow> = {}): RunRow => ({ ran_at: '2026-12-07T11:45:20Z', want: 12, want_read: 12, acceptable: 41, acceptable_read: 30, not_fit: 9, ms: 4200, error: null, ...over })

describe('the research note on the card (punch list #464, step 4)', () => {
  describe('the violet chip', () => {
    it('says the time for a note of today, in the company’s zone', () => {
      expect(noteChipWords('2026-12-07T12:12:00Z', '2026-12-07')).toBe('Read by a robot, 6:12 AM')
    })
    it('says the day for an older note, with the year when it is not this year’s', () => {
      expect(noteChipWords('2026-12-06T12:12:00Z', '2026-12-07')).toBe('Read by a robot, Dec 6')
      expect(noteChipWords('2026-12-30T12:12:00Z', '2027-01-02')).toBe('Read by a robot, Dec 30, 2026')
    })
    it('a note read late in the evening is still the day the office saw, not the next one', () => {
      // 02:30 UTC on the 8th is 8:30 PM on the 7th in the company’s zone.
      expect(noteChipWords('2026-12-08T02:30:00Z', '2026-12-07')).toBe('Read by a robot, 8:30 PM')
    })
    it('says who read it and no time when the time cannot be read', () => {
      expect(noteChipWords('not a time', '2026-12-07')).toBe(NOTE_CHIP_HEAD)
    })
  })

  describe('could not find', () => {
    it('is the last row’s label, and its words are each thing looked for', () => {
      expect(COULD_NOT_FIND_LABEL).toBe('Could not find')
      expect(couldNotFindWords(['Who to ask for, and an office phone.', ' ', 'Who owns the lot. Nobody has opened it at the county yet.'])).toBe('Who to ask for, and an office phone. Who owns the lot. Nobody has opened it at the county yet.')
    })
    it('is nothing when the run found everything', () => {
      expect(couldNotFindWords([])).toBeNull()
      expect(couldNotFindWords(['  '])).toBeNull()
    })
  })

  describe('the count on the page', () => {
    it('says how many were read and how many wait, then what it covers and when', () => {
      const line = runLine(run(), '2026-12-07')
      expect(plainSentence(line.words)).toBe('A robot read 12 of 12 in We want it and 30 of 41 in Acceptable. 11 wait for the next run.')
      expect(line.tail).toBe('Every city, today at 5:45 AM.')
      expect(line.failed).toBe(false)
    })
    it('names the day of a run that was not today', () => {
      expect(runLine(run({ ran_at: '2026-12-06T11:45:20Z' }), '2026-12-07').tail).toBe('Every city, Dec 6 at 5:45 AM.')
    })
    it('a run that failed says its reason once, ends on one full stop, and keeps the tail', () => {
      const line = runLine(run({ error: 'Could not read the builders: the read timed out.' }), '2026-12-07')
      expect(plainSentence(line.words)).toBe("The robot's last read did not finish: Could not read the builders: the read timed out.")
      expect(line.failed).toBe(true)
      expect(line.tail).toBe('Every city, today at 5:45 AM.')
      expect(plainSentence(runLine(run({ error: 'the database refused' }), '2026-12-07').words)).toBe("The robot's last read did not finish: the database refused.")
    })
    it('says no time when the run’s time cannot be read', () => {
      expect(runLine(run({ ran_at: '' }), '2026-12-07').tail).toBe('Every city.')
    })
  })

  describe('which permits a deck still asks for', () => {
    it('asks each permit once, in the deck’s order', () => {
      expect(noteIdsToAsk(['a', 'b', 'a', 'c'], new Set(['b']))).toEqual(['a', 'c'])
      expect(noteIdsToAsk(['a', 'b'], new Set(['a', 'b']))).toEqual([])
      expect(noteIdsToAsk([], new Set())).toEqual([])
    })
    it('a deck is asked when every permit of it was, and an empty deck waits on nothing', () => {
      expect(notesAsked(['a', 'b'], new Set(['a']))).toBe(false)
      expect(notesAsked(['a', 'b'], new Set(['a', 'b', 'c']))).toBe(true)
      expect(notesAsked([], new Set())).toBe(true)
    })
  })
})
