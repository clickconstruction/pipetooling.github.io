import { expect, it } from 'vitest'
import { changesSince, type Snapshot } from './reviewJournal'
import type { AstraDraft } from './astraBid'

function draft(count: number, rate: number | null): AstraDraft {
  return {
    kind: 'draft',
    lines: [
      {
        name: 'Lav',
        page: 2,
        source: 'P2 room 10',
        count,
        rate,
        amount: rate == null ? null : count * rate,
        book: null,
      },
    ],
    uncertainty: '',
    assumptions: '',
    exclusions: '',
  }
}
const earlier: Snapshot = {
  state: 'waiting',
  revision: 'one',
  question: 'Two?',
  decisions: [],
  draft: draft(3, null),
}
it('distinguishes a source change, an answered question and a quantity and price difference', () => {
  const next: Snapshot = {
    ...earlier,
    revision: 'two',
    question: null,
    decisions: [
      {
        event: 'one',
        question: { kind: 'question', question: 'Two?' },
        answer: 'Two per P2',
        at: '2026-12-30',
        by: 'me',
      },
    ],
    draft: draft(2, 40),
  }
  const delta = changesSince(earlier, next)
  expect(delta.map((x) => x.label)).toEqual([
    'Source or pricing revision',
    'Open question',
    'Answer saved',
    'Lav · PDF 2',
  ])
  expect(delta[3]?.before).toContain('3 ea · Unpriced')
  expect(delta[3]?.after).toContain('2 ea')
  expect(delta[3]?.after).toContain('80')
})
it('preserves duplicates and avoids treating a hold as removed work', () => {
  const work = draft(2, 40)
  work.lines.push({ ...work.lines[0]!, source: 'P2 room 12' })
  const old = { ...earlier, draft: work }
  const next = { ...old, draft: { ...work, lines: [...work.lines].reverse() } }
  expect(changesSince(old, next)).toEqual([])
  expect(changesSince(old, earlier)[0]?.before).toContain('room 12')
  const changes = changesSince(old, { ...old, draft: null, state: 'held' })
  expect(changes.map((x) => x.label)).toEqual(['Progress', 'Saved work'])
  expect(changes[1]?.after).toContain('No current draft')
})

it('remembers explicit Counts decisions once per receipt', () => {
  const current: Snapshot = {
    ...earlier,
    counts: [
      {
        id: 'one',
        item: 'Lav',
        action: 'apply',
        before: '3',
        quantity: '2',
        at: '2026-12-30T00:01:02Z',
      },
    ],
  }
  expect(changesSince(earlier, current)[0]).toMatchObject({
    before: '3',
    after: 'Used Astra’s count · 2',
  })
  expect(changesSince(current, current)).toEqual([])
})
