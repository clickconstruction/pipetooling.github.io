import { expect, it } from 'vitest'
import { ownReservation, siblingsFinished } from '../../../supabase/functions/_shared/sealedEstimate'

it('does not identify a reserved shadow to a different robot', () => {
  expect(ownReservation({ twin_user_id: 'first' }, 'first')).toBe(true)
  expect(ownReservation({ twin_user_id: 'first' }, 'second')).toBe(false)
  expect(ownReservation({}, 'second')).toBe(false)
})

it('keeps the old scorecard closed until the other round has finished', () => {
  const copies = [{ id: 'round', bid_number: '101' }, { id: 'shadow', bid_number: 102 }]
  const closed = [{ shadow_bid_id: 'shadow', status: 'scored' }]
  const scored = [{ twin_bid_number: '101' }]
  expect(siblingsFinished(copies, closed, scored)).toBe(true)
  expect(siblingsFinished(copies, closed, [])).toBe(false)
  expect(siblingsFinished(copies, [], scored)).toBe(false)
  for (const status of ['locked', 'open', 'unknown']) {
    expect(siblingsFinished(copies, [{ shadow_bid_id: 'shadow', status }], [...scored, { twin_bid_number: '102' }])).toBe(false)
  }
  expect(siblingsFinished([{ id: 'other', bid_number: null }], [], [{ twin_bid_number: null }])).toBe(false)
})
