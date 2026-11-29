import { describe, expect, it } from 'vitest'
import { DatabaseError, databaseErrorFromResult } from '../../utils/errorHandling'
import { NEW_TASK_HALF_SENT_DOOR, NEW_TASK_HALF_SENT_NO_SIGNAL, editTaskHalfSavedWords, newTaskHalfSentWords } from './newTaskHalfSent'

const NOTHING_LEFT = { photo: false, lines: false }
// A result's error is a plain object, as supabase-js answers it.
const refused = (operation: string): DatabaseError =>
  databaseErrorFromResult({ message: 'new row violates row-level security policy', code: '42501' }, operation, 403)
const lostSignal = (operation: string): DatabaseError => databaseErrorFromResult({ message: 'TypeError: Failed to fetch' }, operation, 0)

describe('newTaskHalfSentWords (finding 488)', () => {
  it('names what is missing, the reason and the door', () => {
    expect(newTaskHalfSentWords('people', refused('save task people'), NOTHING_LEFT)).toBe(
      `The task was made, but nobody was put on it. You don't have permission to save task people. ${NEW_TASK_HALF_SENT_DOOR}`,
    )
    expect(newTaskHalfSentWords('days', refused('save task days'), NOTHING_LEFT)).toBe(
      `The task was made, but not all of its days were saved. You don't have permission to save task days. ${NEW_TASK_HALF_SENT_DOOR}`,
    )
  })

  it('a lost signal never reads as nothing saved: the task was made', () => {
    const words = newTaskHalfSentWords('days', lostSignal('save task days'), NOTHING_LEFT)
    expect(words).toBe(`The task was made, but not all of its days were saved. ${NEW_TASK_HALF_SENT_NO_SIGNAL} ${NEW_TASK_HALF_SENT_DOOR}`)
    expect(words).not.toContain('nothing was saved')
    // A fetch that threw, with nothing to turn it into a result.
    expect(newTaskHalfSentWords('people', new TypeError('Failed to fetch'), NOTHING_LEFT)).toContain(NEW_TASK_HALF_SENT_NO_SIGNAL)
  })

  it('a server reason with no stop of its own gets one', () => {
    const words = newTaskHalfSentWords('people', databaseErrorFromResult({ message: 'duplicate key value', code: '23505' }, 'save task people', 409), NOTHING_LEFT)
    expect(words).toBe(`The task was made, but nobody was put on it. Failed to save task people: duplicate key value. ${NEW_TASK_HALF_SENT_DOOR}`)
  })

  it('says what else the window held that was not written', () => {
    const err = refused('save task people')
    expect(newTaskHalfSentWords('people', err, { photo: true, lines: false })).toContain(' Its photo was not saved either. Open it from')
    expect(newTaskHalfSentWords('people', err, { photo: false, lines: true })).toContain(' Its Done when… lines were not saved either. Open it from')
    expect(newTaskHalfSentWords('people', err, { photo: true, lines: true })).toContain(' Its photo and its Done when… lines were not saved either. Open it from')
  })

  it('a thrown value with no words still says something', () => {
    expect(newTaskHalfSentWords('people', null, NOTHING_LEFT)).toBe(`The task was made, but nobody was put on it. The server gave no reason. ${NEW_TASK_HALF_SENT_DOOR}`)
  })
})

describe('editTaskHalfSavedWords (finding 505)', () => {
  it('says what was saved and what was not, the reason, and that Save can be pressed again', () => {
    expect(editTaskHalfSavedWords('peopleOff', refused('save task people'))).toBe(
      "The task was saved, but its people were not changed. You don't have permission to save task people. Press Save again to finish it.",
    )
    expect(editTaskHalfSavedWords('peopleOn', refused('save task people'))).toBe(
      "The task was saved, but nobody is on it now. You don't have permission to save task people. Press Save again to put its people back.",
    )
    // The day rows' failure comes back as the server's words alone.
    expect(editTaskHalfSavedWords('days', new Error('new row violates row-level security policy'))).toBe(
      'The task was saved, but not all of its days were. new row violates row-level security policy. Press Save again to finish it.',
    )
  })

  it('a lost signal never reads as nothing saved: the task’s own row was', () => {
    for (const lost of [lostSignal('save task people'), new Error('TypeError: Failed to fetch'), new TypeError('Failed to fetch')]) {
      const words = editTaskHalfSavedWords('peopleOn', lost)
      expect(words).toBe(`The task was saved, but nobody is on it now. ${NEW_TASK_HALF_SENT_NO_SIGNAL} Press Save again to put its people back.`)
      expect(words).not.toContain('nothing was saved')
    }
  })
})
