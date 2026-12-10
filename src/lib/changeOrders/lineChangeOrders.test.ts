import { describe, expect, it } from 'vitest'
import { lineChangeOrderTags } from './lineChangeOrders'

const co = (id: string, estimateNumber: number, number: number, what: string) => ({ row: { id, estimate_number: estimateNumber }, number, what })

describe('lineChangeOrderTags — a line wears the number of the change order it came from (punch list #511)', () => {
  const lines = [co('co-a', 301, 1, 'Add floor drains, mech room'), co('co-b', 318, 3, '')]

  it('tags a line with its change order’s number on the contract, the sentence behind it and its page', () => {
    const tags = lineChangeOrderTags(
      [
        { id: 'f-rough', source_estimate_id: null },
        { id: 'f-drain', source_estimate_id: 'co-a' },
        { id: 'f-drain-2', source_estimate_id: 'co-a' },
        { id: 'f-main', source_estimate_id: 'co-b' },
      ],
      lines,
    )
    expect([...tags.keys()]).toEqual(['f-drain', 'f-drain-2', 'f-main'])
    expect(tags.get('f-drain')).toEqual({ estimateId: 'co-a', number: 1, label: 'CO 1', title: 'This line came from change order 1: Add floor drains, mech room', href: '/estimates/301' })
    // The number is the contract's, not the line's place in the list.
    expect(tags.get('f-main')).toMatchObject({ label: 'CO 3', title: 'This line came from change order 3', href: '/estimates/318' })
  })

  it('makes no claim where nothing is known', () => {
    // A line that remembers nothing, one whose column was never read, and one whose change order the list does not hold.
    expect(lineChangeOrderTags([{ id: 'f1', source_estimate_id: null }, { id: 'f2' }, { id: 'f3', source_estimate_id: 'gone' }], lines).size).toBe(0)
    // The list not read yet, or empty.
    expect(lineChangeOrderTags([{ id: 'f-drain', source_estimate_id: 'co-a' }], null).size).toBe(0)
    expect(lineChangeOrderTags([{ id: 'f-drain', source_estimate_id: 'co-a' }], []).size).toBe(0)
    // A form kept on the device has no row and tags nothing.
    expect(lineChangeOrderTags([{ id: 'f-drain', source_estimate_id: 'co-a' }], [{ row: null, number: 1, what: 'A draft' }]).size).toBe(0)
  })
})
