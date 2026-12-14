import { expect, it } from 'vitest'
import type { BidCountRow } from '../../types/bids'
import { compareCounts } from './astraCounts'

const line = { name: 'Lav', count: 3, page: 1, source: 'P1', rate: null, amount: null, book: null }
const slot = { row: 'a', have: 3, stamp: 'v1', changed: false, decision: null, block: null }
const row = { id: 'a', count: 3, fixture: 'Lav' } as BidCountRow
it('puts differences first without renumbering the original draft', () => {
  const items = compareCounts([line, { ...line, name: 'Sink' }, { ...line, name: 'WC' }],
    [slot, { ...slot, row: null, have: null }, { ...slot, row: null, have: null, decision: 'keep' }], [row])
  expect(items.map(x => [x.index, x.group])).toEqual([[1, 'difference'], [0, 'match'], [2, 'done']])
})

it('blocks a pending manual change, missing target, duplicate or server hold', () => {
  expect(compareCounts([line], [], [row])[0]?.warning).toBeTruthy()
  for (const rows of [[], [row, row], [{ ...row, count: 4 }], [{ ...row, id: 'b' }]]) {
    expect(compareCounts([line], [slot], rows)[0]?.reload).toBe(true)
  }
  expect(compareCounts([line], [{ ...slot, block: 'scope' }], [row])[0]?.warning).toMatch(/unit/)
})
