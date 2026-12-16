import { describe, expect, it } from 'vitest'
import { PICK_LIMIT, PICK_NONE, PICK_UNREAD, pickOptions, picksToRead, type PickOrder } from './orderPick'

const order = (id: string, name: string, createdAt: string, status = 'finalized'): PickOrder => ({ id, name, status, createdAt })

describe('pickOptions', () => {
  it('offers none first, then the orders newest first', () => {
    const got = pickOptions([order('a', 'Job Parts 1139', '2026-12-01T10:00:00Z'), order('b', 'PO: Rough-in', '2026-12-11T10:00:00Z')], null)
    expect(got).toEqual([
      { value: '', label: PICK_NONE },
      { value: 'b', label: 'PO: Rough-in' },
      { value: 'a', label: 'Job Parts 1139' },
    ])
  })

  it('says a draft is a draft, and tells two orders of one name apart by their day', () => {
    const got = pickOptions([order('a', 'Copy of  Trim', '2026-12-01T10:00:00Z', 'draft'), order('b', 'copy of trim', '2026-12-11T10:00:00Z'), order('c', 'Other', '2026-11-30T10:00:00Z')], null)
    expect(got.map((o) => o.label)).toEqual([PICK_NONE, 'copy of trim · made Dec 11', 'Copy of Trim · made Dec 1 · draft', 'Other'])
  })

  it('keeps the newest 200 and always shows the picked one', () => {
    const many = Array.from({ length: PICK_LIMIT + 5 }, (_, i) => order(`o${i}`, `Order ${i}`, `2026-01-01T00:${String(Math.floor(i / 60)).padStart(2, '0')}:${String(i % 60).padStart(2, '0')}Z`))
    const none = pickOptions(many, null)
    expect(none).toHaveLength(PICK_LIMIT + 1)
    expect(none[1]).toEqual({ value: `o${PICK_LIMIT + 4}`, label: `Order ${PICK_LIMIT + 4}` })
    const picked = pickOptions(many, 'o0')
    expect(picked).toHaveLength(PICK_LIMIT + 2)
    expect(picked[picked.length - 1]).toEqual({ value: 'o0', label: 'Order 0' })
  })

  it('shows a picked order read by its id, and one the person cannot open', () => {
    const orders = [order('a', 'Newest', '2026-12-11T10:00:00Z')]
    expect(pickOptions(orders, 'old', [order('old', 'An older order', '2025-01-01T00:00:00Z')]).map((o) => o.label)).toEqual([PICK_NONE, 'Newest', 'An older order'])
    expect(pickOptions(orders, 'hidden')).toEqual([
      { value: '', label: PICK_NONE },
      { value: 'a', label: 'Newest' },
      { value: 'hidden', label: PICK_UNREAD },
    ])
  })

  it('names an order with no name', () => {
    expect(pickOptions([order('a', '  ', '2026-12-11T10:00:00Z')], null)[1]).toEqual({ value: 'a', label: 'An order with no name' })
  })
})

describe('picksToRead', () => {
  it('lists each picked order the list does not hold, once', () => {
    expect(picksToRead([order('a', 'A', '2026-12-11T10:00:00Z')], { r1: 'a', r2: 'z', r3: 'z', r4: 'm' })).toEqual(['m', 'z'])
  })
})
