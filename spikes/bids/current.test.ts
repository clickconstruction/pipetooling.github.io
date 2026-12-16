import { describe, it, expect } from 'vitest'
import {
  arrange,
  dayOf,
  dueText,
  groupFor,
  signals,
  suggestion,
  type CurrentBid,
} from './current'

const blank: CurrentBid = {
  number: null,
  name: 'Clinic',
  builder: null,
  estimator: null,
  due: null,
  time: null,
  plans: false,
  counts: 0,
  lines: 0,
  prices: 0,
  value: false,
  reviewed: false,
  proposal: false,
  submission: false,
  questions: 0,
}
const day = '2026-12-16'
describe('Read-only snapshot', () => {
  it('uses Central time and preserves missing deadlines', () => {
    expect(dayOf('2026-12-17T01:00:00Z')).toBe(day)
    expect(dueText(blank, day)).toBe('No date set')
    expect(dueText({ ...blank, due: day }, day)).toBe('Today')
  })
  it('shows records independently without filling earlier steps or counting a delivery link as a proposal', () => {
    expect(
      signals({ ...blank, prices: 2, counts: 1, submission: true }),
    ).toEqual([false, true, false, true, false])
    expect(signals({ ...blank, value: true })[3]).toBe(true)
  })
  it('prioritizes an estimator question even on an overdue bid', () => {
    const old = { ...blank, due: '2026-10-01' }
    const ask = { ...old, questions: 2 }
    const upcoming = { ...blank, due: '2026-12-20' }
    const today = { ...blank, due: day }
    expect(groupFor(ask, day)).toBe(0)
    expect(suggestion(ask)).toBe('2 Astra questions')
    expect(arrange([old, upcoming, blank, ask, today], day)).toEqual([
      ask,
      today,
      upcoming,
      old,
      blank,
    ])
  })
})
