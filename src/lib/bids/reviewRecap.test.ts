import { expect, it } from 'vitest'
import { recapOf, type RecapRow } from './reviewRecap'
import type { Snapshot } from './reviewJournal'

const previous: Snapshot = {
  state: 'running',
  step: 'takeoff',
  revision: 'a',
  decisions: [],
  due: '2027-02-01',
}
const base: RecapRow = { id: 'one', seen: '2026-12-29T18:00:00Z', previous, revision: 'b' }

it('counts material changes and keeps before and now in order', () => {
  const view = recapOf({
    ...base,
    current: {
      ...previous,
      due: '2027-02-06',
      revision: 'b',
      state: 'waiting',
      question: 'Include floor two?',
    },
  })
  expect(view.label).toBe('4 changes')
  expect(view.changes.map((c) => c.label)).toEqual([
    'Source or pricing revision',
    'Due date',
    'Progress',
    'Open question',
  ])
  expect(view.changes[view.changes.length - 1]?.after).toBe('Include floor two?')
  expect(view.revisionChanged).toBe(true)
})
it('keeps first reviews, routine steps and unchanged decisions out of the unread count', () => {
  expect(recapOf({ id: 'one', seen: null }).label).toBe('First review')
  for (const state of ['queued', 'running'] as const)
    expect(recapOf({ ...base, current: { ...previous, state, step: 'pricing' } }).changes).toEqual([])
  expect(recapOf({ ...base, previous: null, current: null }).label).toBe('Last visit')
})
it('shows recent answers, notes and count choices together and identifies the earlier basis', () => {
  const view = recapOf({
    ...base,
    notes: [
      {
        id: 'a',
        at: '2026-12-27T18:00:00Z',
        subject: 'Fee',
        detail: 'Confirm before including',
        choice: 'fee',
        revision: 'a',
      },
    ],
    answers: [{ at: '2026-12-28T18:00:00Z', question: 'Use P1?', answer: 'Use P2', earlier: false }],
    counts: [
      { id: 'c', action: 'keep', item: 'Lav', at: '2026-12-29T18:00:00Z', before: '1', quantity: '3' },
    ],
  })
  expect(view.label).toBe('See my last decision')
  expect(view.decisions.map((d) => d.label)).toEqual(['Count', 'Your answer', 'Fee check'])
  expect(view.decisions[view.decisions.length - 1]?.earlier).toBe(true)
})
