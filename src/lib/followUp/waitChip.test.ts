/**
 * The wait chip's words (v2.8773): one sentence New and Needs a reply both read, its number marked as a value, counted
 * against the clock it is handed.
 */
import { describe, expect, it } from 'vitest'
import { DEMO_MESSAGES, DEMO_NOW } from '../messages/messagesDemo'
import { courtOf } from '../messages/thread'
import { plainSentence, sentenceParts } from '../valuesInPlace'
import { OUR_MOVE_WHY, ourMoveWait } from './waitChip'

const NOW = '2026-11-28T18:00:00.000Z'
const before = (mins: number) => new Date(Date.parse(NOW) - mins * 60_000).toISOString()

describe('ourMoveWait', () => {
  it('says the wait in minutes, hours, then days', () => {
    const plain = (mins: number) => plainSentence(ourMoveWait(before(mins), NOW)!)
    expect(plain(12)).toBe('Our move · 12 min')
    expect(plain(3 * 60)).toBe('Our move · 3 h')
    expect(plain(24 * 60)).toBe('Our move · 1 d')
    expect(plain(23 * 24 * 60)).toBe('Our move · 23 d')
  })

  it('marks the number as a value apart from its words', () => {
    expect(sentenceParts(ourMoveWait(before(3 * 60), NOW)!)).toEqual(['Our move · ', { kind: 'wait', text: '3 h' }])
  })

  it('a line that came this minute, or a clock a little behind it, reads one minute, never zero or less', () => {
    expect(plainSentence(ourMoveWait(NOW, NOW)!)).toBe('Our move · 1 min')
    expect(plainSentence(ourMoveWait(NOW, before(5))!)).toBe('Our move · 1 min')
  })

  it('counts against the clock it is handed: a row kept last evening counts from this morning', () => {
    const line = '2026-10-02T16:00:00.000Z'
    expect(plainSentence(ourMoveWait(line, '2026-10-02T17:00:00.000Z')!)).toBe('Our move · 1 h')
    expect(plainSentence(ourMoveWait(line, '2026-10-03T13:00:00.000Z')!)).toBe('Our move · 21 h')
  })

  it('is null with no line, or a time that cannot be read, so the row draws no chip', () => {
    expect(ourMoveWait(null, NOW)).toBeNull()
    expect(ourMoveWait(undefined, NOW)).toBeNull()
    expect(ourMoveWait('', NOW)).toBeNull()
    expect(ourMoveWait('not a time', NOW)).toBeNull()
    expect(ourMoveWait(before(5), 'not a time')).toBeNull()
  })

  it('reads as the thread’s own strip does for the same line', () => {
    for (const id of ['greg', 'jonah', 'marcus', 'unk1']) {
      const court = courtOf(DEMO_MESSAGES, id, DEMO_NOW)
      expect(court.side).toBe('ours')
      expect(plainSentence(ourMoveWait(court.sinceIso, DEMO_NOW)!)).toBe(court.word)
    }
  })

  it('the hover says why the move is ours and what the number counts from', () => {
    expect(OUR_MOVE_WHY).toBe('Their word was last, so the next move is ours. It counts from their last message.')
  })
})
